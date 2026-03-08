const { getDb } = require('../db');
const { verifyToken } = require('../auth');

function setupSocket(io) {
  io.use((socket, next) => {
    const token = socket.handshake.auth.token;
    if (!token) {
      return next(new Error('Nicht authentifiziert'));
    }

    const user = verifyToken(token);
    if (!user) {
      return next(new Error('Ungültiger Token'));
    }

    socket.user = user;
    next();
  });

  io.on('connection', (socket) => {
    console.log(`Socket verbunden: ${socket.user.username} (${socket.id})`);

    // Join hunt room
    socket.on('join-hunt', ({ huntId, huntVehicleId }) => {
      const room = `hunt-${huntId}`;
      socket.join(room);
      socket.huntId = huntId;
      socket.huntVehicleId = huntVehicleId;
      console.log(`${socket.user.username} tritt Schnitzeljagd ${huntId} bei (Fahrzeug: ${huntVehicleId || 'Übungsleitung'})`);
    });

    // Join command room (Übungsleitung)
    socket.on('join-command', ({ huntId }) => {
      const room = `hunt-${huntId}`;
      const commandRoom = `command-${huntId}`;
      socket.join(room);
      socket.join(commandRoom);
      socket.huntId = huntId;
      console.log(`${socket.user.username} ist Übungsleitung für Schnitzeljagd ${huntId}`);
    });

    // GPS position update from tablet
    socket.on('position-update', ({ huntVehicleId, latitude, longitude }) => {
      if (!socket.huntId || !huntVehicleId) return;

      const db = getDb();

      // Save position to DB
      db.prepare(
        'INSERT INTO vehicle_positions (hunt_vehicle_id, latitude, longitude) VALUES (?, ?, ?)'
      ).run(huntVehicleId, latitude, longitude);

      // Broadcast to command room
      io.to(`command-${socket.huntId}`).emit('vehicle-position', {
        huntVehicleId,
        latitude,
        longitude,
        timestamp: new Date().toISOString(),
      });

      // Check proximity to current station
      const currentStation = db.prepare(`
        SELECT * FROM hunt_stations
        WHERE hunt_vehicle_id = ? AND hunt_id = ? AND status IN ('pending', 'wrong')
        ORDER BY station_order ASC
        LIMIT 1
      `).get(huntVehicleId, socket.huntId);

      if (currentStation) {
        const distance = haversineDistance(
          latitude, longitude,
          currentStation.latitude, currentStation.longitude
        );

        if (distance <= 10 && currentStation.status === 'pending') {
          // Mark station as reached
          db.prepare(
            "UPDATE hunt_stations SET status = 'reached', reached_at = CURRENT_TIMESTAMP WHERE id = ?"
          ).run(currentStation.id);

          // Notify tablet
          socket.emit('station-reached', {
            stationId: currentStation.id,
            questionId: currentStation.question_id,
          });

          // Notify command
          io.to(`command-${socket.huntId}`).emit('station-status-changed', {
            stationId: currentStation.id,
            huntVehicleId,
            status: 'reached',
          });
        }

        // Send distance to tablet
        socket.emit('distance-update', {
          stationId: currentStation.id,
          distance: Math.round(distance),
        });
      }
    });

    // Station resolved by command (correct/wrong)
    socket.on('resolve-station', ({ huntId, stationId, status }) => {
      if (!['correct', 'wrong'].includes(status)) return;

      const db = getDb();
      db.prepare(
        'UPDATE hunt_stations SET status = ?, resolved_at = CURRENT_TIMESTAMP WHERE id = ?'
      ).run(status, stationId);

      const station = db.prepare(`
        SELECT hs.*, q.text as question_text
        FROM hunt_stations hs
        JOIN questions q ON hs.question_id = q.id
        WHERE hs.id = ?
      `).get(stationId);

      if (!station) return;

      // Notify all in hunt room
      io.to(`hunt-${huntId}`).emit('station-resolved', {
        stationId,
        huntVehicleId: station.hunt_vehicle_id,
        status,
      });

      // If correct, send next station info to the vehicle
      if (status === 'correct') {
        const nextStation = db.prepare(`
          SELECT hs.*, q.text as question_text
          FROM hunt_stations hs
          JOIN questions q ON hs.question_id = q.id
          WHERE hs.hunt_vehicle_id = ? AND hs.hunt_id = ? AND hs.status = 'pending'
          ORDER BY hs.station_order ASC
          LIMIT 1
        `).get(station.hunt_vehicle_id, huntId);

        io.to(`hunt-${huntId}`).emit('next-station', {
          huntVehicleId: station.hunt_vehicle_id,
          station: nextStation || null,
          allDone: !nextStation,
        });
      }

      // Broadcast updated overview
      broadcastOverview(io, huntId);
    });

    socket.on('disconnect', () => {
      console.log(`Socket getrennt: ${socket.user.username} (${socket.id})`);
    });
  });
}

function broadcastOverview(io, huntId) {
  const db = getDb();

  const vehicles = db.prepare(`
    SELECT hv.*, v.name as vehicle_name, fd.name as fire_department_name
    FROM hunt_vehicles hv
    JOIN vehicles v ON hv.vehicle_id = v.id
    JOIN fire_departments fd ON hv.fire_department_id = fd.id
    WHERE hv.hunt_id = ?
  `).all(huntId);

  const stations = db.prepare(`
    SELECT hs.*, q.text as question_text
    FROM hunt_stations hs
    JOIN questions q ON hs.question_id = q.id
    WHERE hs.hunt_id = ?
    ORDER BY hs.hunt_vehicle_id, hs.station_order
  `).all(huntId);

  const overview = vehicles.map(v => ({
    ...v,
    stations: stations.filter(s => s.hunt_vehicle_id === v.id),
    totalStations: stations.filter(s => s.hunt_vehicle_id === v.id).length,
    completedStations: stations.filter(s => s.hunt_vehicle_id === v.id && s.status === 'correct').length,
    wrongStations: stations.filter(s => s.hunt_vehicle_id === v.id && s.status === 'wrong').length,
  }));

  io.to(`command-${huntId}`).emit('hunt-overview', overview);
}

// Haversine formula to calculate distance between two GPS points in meters
function haversineDistance(lat1, lon1, lat2, lon2) {
  const R = 6371000; // Earth radius in meters
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function toRad(deg) {
  return deg * (Math.PI / 180);
}

module.exports = { setupSocket };
