import { useState, useEffect, useRef, useCallback } from 'react';
import L from 'leaflet';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../hooks/useSocket';
import { useToast } from './ui/Toast';
import MapContainer, { redIcon, greenIcon } from './ui/Map';
import ProgressBar from './ui/ProgressBar';

const vehicleColors = ['#3B82F6', '#EF4444', '#10B981', '#F59E0B', '#8B5CF6', '#EC4899', '#06B6D4', '#F97316'];

export default function CommandView({ huntId, onBack }) {
  const { token, apiFetch } = useAuth();
  const { socket, connected } = useSocket(token);
  const toast = useToast();

  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [hunt, setHunt] = useState(null);

  const mapRef = useRef(null);
  const vehicleMarkersRef = useRef({});
  const stationMarkersRef = useRef([]);

  // Load initial data
  useEffect(() => {
    loadOverview();
  }, [huntId]);

  async function loadOverview() {
    try {
      const data = await apiFetch(`/hunts/${huntId}/overview`);
      setHunt(data.hunt);
      setOverview(data.vehicles);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }

  // Join command room
  useEffect(() => {
    if (!socket || !huntId) return;
    socket.emit('join-command', { huntId });
  }, [socket, huntId]);

  // Socket listeners
  useEffect(() => {
    if (!socket) return;

    socket.on('vehicle-position', ({ huntVehicleId, latitude, longitude }) => {
      updateVehiclePosition(huntVehicleId, latitude, longitude);
    });

    socket.on('hunt-overview', (data) => {
      setOverview(data);
    });

    socket.on('station-status-changed', () => {
      loadOverview();
    });

    socket.on('station-resolved', () => {
      loadOverview();
    });

    return () => {
      socket.off('vehicle-position');
      socket.off('hunt-overview');
      socket.off('station-status-changed');
      socket.off('station-resolved');
    };
  }, [socket]);

  function updateVehiclePosition(huntVehicleId, lat, lng) {
    if (!mapRef.current) return;

    if (vehicleMarkersRef.current[huntVehicleId]) {
      vehicleMarkersRef.current[huntVehicleId].setLatLng([lat, lng]);
    } else {
      const idx = Object.keys(vehicleMarkersRef.current).length;
      const color = vehicleColors[idx % vehicleColors.length];

      const marker = L.circleMarker([lat, lng], {
        radius: 10,
        fillColor: color,
        fillOpacity: 1,
        color: 'white',
        weight: 3,
      }).addTo(mapRef.current);

      vehicleMarkersRef.current[huntVehicleId] = marker;
    }

    // Update popup with vehicle name
    if (overview) {
      const vehicle = overview.find(v => v.id === huntVehicleId);
      if (vehicle && vehicleMarkersRef.current[huntVehicleId]) {
        vehicleMarkersRef.current[huntVehicleId].bindPopup(
          `${vehicle.vehicle_name} (${vehicle.fire_department_name})`
        );
      }
    }
  }

  const onMapReady = useCallback((map) => {
    mapRef.current = map;

    // Add station markers from overview
    if (overview) {
      overview.forEach(vehicle => {
        vehicle.stations?.forEach(station => {
          const icon = station.status === 'correct' ? greenIcon : redIcon;
          const marker = L.marker([station.latitude, station.longitude], { icon })
            .addTo(map)
            .bindPopup(`Station ${station.station_order}`);
          stationMarkersRef.current.push(marker);
        });

        // Show vehicle position
        if (vehicle.position) {
          updateVehiclePosition(vehicle.id, vehicle.position.latitude, vehicle.position.longitude);
        }
      });

      // Fit bounds
      const allPoints = [];
      overview.forEach(v => {
        v.stations?.forEach(s => allPoints.push([s.latitude, s.longitude]));
        if (v.position) allPoints.push([v.position.latitude, v.position.longitude]);
      });
      if (allPoints.length > 0) {
        map.fitBounds(allPoints, { padding: [30, 30] });
      }
    }
  }, [overview]);

  async function resolveStation(stationId, status) {
    try {
      if (socket) {
        socket.emit('resolve-station', { huntId, stationId, status });
      }
      await apiFetch(`/hunts/${huntId}/station/${stationId}/resolve`, {
        method: 'POST',
        body: JSON.stringify({ status }),
      });
      toast.success(status === 'correct' ? 'Als korrekt markiert!' : 'Als falsch markiert!');
      loadOverview();
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function finishHunt() {
    if (!confirm('Schnitzeljagd wirklich beenden?')) return;
    try {
      await apiFetch(`/hunts/${huntId}/finish`, { method: 'POST' });
      toast.success('Schnitzeljagd beendet!');
      onBack();
    } catch (err) {
      toast.error(err.message);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin w-12 h-12 border-4 border-fw-red border-t-transparent rounded-full" />
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col">
      {/* Header */}
      <div className="bg-fw-gray-light px-4 py-3 flex justify-between items-center shrink-0">
        <div className="flex items-center gap-4">
          <button onClick={onBack} className="text-gray-400 hover:text-white">&#8592; Zurück</button>
          <h1 className="text-lg font-bold">&#128225; Übungsleitung: {hunt?.name}</h1>
        </div>
        <div className="flex items-center gap-4">
          <span className={connected ? 'text-green-400 text-sm' : 'text-red-400 text-sm'}>
            {connected ? '&#128994; Live' : '&#128308; Getrennt'}
          </span>
          <button onClick={finishHunt} className="btn-danger text-sm py-1 px-3">
            Beenden
          </button>
        </div>
      </div>

      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
        {/* Map */}
        <div className="h-1/2 lg:h-full lg:flex-1">
          <MapContainer
            center={[47.5, 13.0]}
            zoom={10}
            onMapReady={onMapReady}
            className="h-full"
            style={{ height: '100%', borderRadius: 0 }}
          />
        </div>

        {/* Vehicle list */}
        <div className="h-1/2 lg:h-full lg:w-96 overflow-y-auto bg-fw-gray p-4 space-y-4">
          <h2 className="text-lg font-bold">Fahrzeuge</h2>

          {overview?.map((vehicle, idx) => {
            const correct = vehicle.completedStations || vehicle.stations?.filter(s => s.status === 'correct').length || 0;
            const wrong = vehicle.wrongStations || vehicle.stations?.filter(s => s.status === 'wrong').length || 0;
            const total = vehicle.totalStations || vehicle.stations?.length || 0;
            const currentStation = vehicle.stations?.find(s => ['pending', 'reached', 'wrong'].includes(s.status));

            return (
              <div key={vehicle.id} className="card">
                <div className="flex items-center gap-2 mb-2">
                  <div
                    className="w-4 h-4 rounded-full shrink-0"
                    style={{ backgroundColor: vehicleColors[idx % vehicleColors.length] }}
                  />
                  <h3 className="font-bold">{vehicle.vehicle_name}</h3>
                  <span className="text-gray-400 text-sm">({vehicle.fire_department_name})</span>
                </div>

                <ProgressBar total={total} correct={correct} wrong={wrong} className="mb-3" />

                {correct === total ? (
                  <div className="text-green-400 font-bold text-center">&#9989; Fertig!</div>
                ) : currentStation ? (
                  <div className="space-y-2">
                    <p className="text-sm text-gray-400">
                      Aktuelle Aufgabe (Station {currentStation.station_order}):
                    </p>
                    <p className="text-sm bg-fw-gray rounded p-2">{currentStation.question_text}</p>

                    <div className="flex items-center gap-1 text-sm">
                      <span className={
                        currentStation.status === 'reached' ? 'text-yellow-400' :
                        currentStation.status === 'wrong' ? 'text-red-400' :
                        'text-gray-400'
                      }>
                        Status: {
                          currentStation.status === 'pending' ? 'Unterwegs' :
                          currentStation.status === 'reached' ? 'Angekommen - wartet auf Funk' :
                          currentStation.status === 'wrong' ? 'Falsch - wartet auf neuen Versuch' :
                          currentStation.status
                        }
                      </span>
                    </div>

                    {(currentStation.status === 'reached' || currentStation.status === 'wrong') && (
                      <div className="flex gap-2 mt-2">
                        <button
                          onClick={() => resolveStation(currentStation.id, 'correct')}
                          className="btn-success flex-1 py-2 text-sm"
                        >
                          &#9989; Korrekt
                        </button>
                        <button
                          onClick={() => resolveStation(currentStation.id, 'wrong')}
                          className="btn-danger flex-1 py-2 text-sm"
                        >
                          &#10060; Falsch
                        </button>
                      </div>
                    )}
                  </div>
                ) : null}
              </div>
            );
          })}

          {(!overview || overview.length === 0) && (
            <p className="text-gray-400 text-center">Keine Fahrzeuge in dieser Schnitzeljagd.</p>
          )}
        </div>
      </div>
    </div>
  );
}
