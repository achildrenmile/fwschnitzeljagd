import { useState, useEffect, useRef, useCallback } from 'react';
import L from 'leaflet';
import { useAuth } from '../context/AuthContext';
import { useGeolocation } from '../hooks/useGeolocation';
import { useSocket } from '../hooks/useSocket';
import { useToast } from './ui/Toast';
import MapContainer, { redIcon, blueIcon } from './ui/Map';

export default function TabletView({ onBack }) {
  const { user, token, apiFetch } = useAuth();
  const toast = useToast();
  const { socket, connected } = useSocket(token);
  const { position, error: geoError, permissionState } = useGeolocation(true);

  const [step, setStep] = useState('select'); // 'select', 'gps-check', 'active', 'done'
  const [activeHunts, setActiveHunts] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [selectedHunt, setSelectedHunt] = useState(null);
  const [selectedVehicle, setSelectedVehicle] = useState(null);
  const [huntVehicleId, setHuntVehicleId] = useState(null);
  const [currentStation, setCurrentStation] = useState(null);
  const [stationStatus, setStationStatus] = useState(null); // 'pending', 'reached', 'waiting', 'correct', 'wrong'
  const [distance, setDistance] = useState(null);
  const [progress, setProgress] = useState({ total: 0, completed: 0 });
  const [loading, setLoading] = useState(true);

  const mapRef = useRef(null);
  const posMarkerRef = useRef(null);
  const targetMarkerRef = useRef(null);
  const lineRef = useRef(null);

  // Load active hunts
  useEffect(() => {
    loadActiveHunts();
  }, []);

  async function loadActiveHunts() {
    try {
      const hunts = await apiFetch('/hunts/active');
      setActiveHunts(hunts);
    } catch (err) {
      toast.error('Fehler beim Laden: ' + err.message);
    } finally {
      setLoading(false);
    }
  }

  async function selectHunt(hunt) {
    setSelectedHunt(hunt);
    try {
      const vehs = await apiFetch(`/hunts/${hunt.id}/vehicles-for-department`);
      setVehicles(vehs);
    } catch (err) {
      toast.error(err.message);
    }
  }

  function selectVehicle(vehicle) {
    setSelectedVehicle(vehicle);
    setHuntVehicleId(vehicle.id);
    setStep('gps-check');
  }

  function startTracking() {
    if (permissionState !== 'granted') {
      toast.error('GPS-Berechtigung muss erteilt werden!');
      return;
    }
    setStep('active');

    // Join hunt via socket
    if (socket) {
      socket.emit('join-hunt', {
        huntId: selectedHunt.id,
        huntVehicleId: huntVehicleId,
      });
    }

    // Load current station
    loadCurrentStation();
  }

  async function loadCurrentStation() {
    try {
      const data = await apiFetch(`/hunts/${selectedHunt.id}/vehicle/${huntVehicleId}/current-station`);
      if (data.all_done) {
        setStep('done');
      } else {
        setCurrentStation(data.station);
        setProgress({ total: data.total, completed: data.completed });
        setStationStatus(data.station.status === 'reached' ? 'reached' : 'pending');
      }
    } catch (err) {
      toast.error(err.message);
    }
  }

  // Send GPS position every 3 seconds
  useEffect(() => {
    if (step !== 'active' || !socket || !position || !huntVehicleId) return;

    const interval = setInterval(() => {
      if (position) {
        socket.emit('position-update', {
          huntVehicleId,
          latitude: position.latitude,
          longitude: position.longitude,
        });
      }
    }, 3000);

    // Send immediately
    socket.emit('position-update', {
      huntVehicleId,
      latitude: position.latitude,
      longitude: position.longitude,
    });

    return () => clearInterval(interval);
  }, [step, socket, position, huntVehicleId]);

  // Socket listeners
  useEffect(() => {
    if (!socket) return;

    socket.on('station-reached', ({ stationId }) => {
      if (currentStation && currentStation.id === stationId) {
        setStationStatus('reached');
      }
      loadCurrentStation();
    });

    socket.on('station-resolved', ({ stationId, huntVehicleId: hvId, status }) => {
      if (hvId === huntVehicleId) {
        setStationStatus(status);
        if (status === 'correct') {
          toast.success('Richtig! Weiter zur nächsten Station!');
        } else if (status === 'wrong') {
          toast.error('Leider falsch. Versuche es nochmal per Funk!');
        }
      }
    });

    socket.on('next-station', ({ huntVehicleId: hvId, station, allDone }) => {
      if (hvId === huntVehicleId) {
        if (allDone) {
          setStep('done');
        } else {
          setTimeout(() => {
            setCurrentStation(station);
            setStationStatus('pending');
            loadCurrentStation();
          }, 2000);
        }
      }
    });

    socket.on('distance-update', ({ distance: dist }) => {
      setDistance(dist);
    });

    return () => {
      socket.off('station-reached');
      socket.off('station-resolved');
      socket.off('next-station');
      socket.off('distance-update');
    };
  }, [socket, currentStation, huntVehicleId]);

  // Update map markers
  const onMapReady = useCallback((map) => {
    mapRef.current = map;
  }, []);

  useEffect(() => {
    if (!mapRef.current || step !== 'active') return;

    // Update position marker
    if (position) {
      if (posMarkerRef.current) {
        posMarkerRef.current.setLatLng([position.latitude, position.longitude]);
      } else {
        posMarkerRef.current = L.circleMarker([position.latitude, position.longitude], {
          radius: 10,
          fillColor: '#3B82F6',
          fillOpacity: 1,
          color: 'white',
          weight: 3,
        }).addTo(mapRef.current);
        posMarkerRef.current.bindPopup('Deine Position');
        mapRef.current.setView([position.latitude, position.longitude], 15);
      }
    }

    // Update target marker
    if (currentStation) {
      if (targetMarkerRef.current) {
        targetMarkerRef.current.setLatLng([currentStation.latitude, currentStation.longitude]);
      } else {
        targetMarkerRef.current = L.marker([currentStation.latitude, currentStation.longitude], {
          icon: redIcon,
        }).addTo(mapRef.current);
        targetMarkerRef.current.bindPopup(`Station ${currentStation.station_order}`);
      }

      // Draw line
      if (position) {
        if (lineRef.current) {
          lineRef.current.setLatLngs([
            [position.latitude, position.longitude],
            [currentStation.latitude, currentStation.longitude],
          ]);
        } else {
          lineRef.current = L.polyline([
            [position.latitude, position.longitude],
            [currentStation.latitude, currentStation.longitude],
          ], {
            color: '#CC0000',
            weight: 3,
            dashArray: '10, 10',
          }).addTo(mapRef.current);
        }
      }
    }
  }, [position, currentStation, step]);

  // Vehicle/Hunt selection
  if (step === 'select') {
    if (loading) {
      return (
        <div className="min-h-screen flex items-center justify-center">
          <div className="text-center">
            <div className="animate-spin w-12 h-12 border-4 border-fw-red border-t-transparent rounded-full mx-auto mb-4" />
            <p className="text-gray-400">Lade aktive Schnitzeljagden...</p>
          </div>
        </div>
      );
    }

    return (
      <div className="min-h-screen p-4">
        <button onClick={onBack} className="text-gray-400 hover:text-white mb-4 text-sm">
          &#8592; Zurück
        </button>

        {activeHunts.length === 0 ? (
          <div className="text-center mt-20">
            <div className="text-6xl mb-4">&#128683;</div>
            <h2 className="text-xl font-bold mb-2">Keine aktive Schnitzeljagd</h2>
            <p className="text-gray-400">Es läuft gerade keine Schnitzeljagd für deine Feuerwehr.</p>
          </div>
        ) : (
          <>
            {!selectedHunt ? (
              <div>
                <h2 className="text-xl font-bold mb-4">Schnitzeljagd auswählen</h2>
                <div className="space-y-3">
                  {activeHunts.map(hunt => (
                    <button
                      key={hunt.id}
                      onClick={() => selectHunt(hunt)}
                      className="card w-full text-left hover:bg-fw-gray-lighter transition-colors"
                    >
                      <h3 className="text-lg font-bold">{hunt.name}</h3>
                      <p className="text-gray-400 text-sm">{hunt.fire_department_name}</p>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div>
                <h2 className="text-xl font-bold mb-4">Fahrzeug auswählen</h2>
                <p className="text-gray-400 mb-4">{selectedHunt.name}</p>
                <div className="space-y-3">
                  {vehicles.map(v => (
                    <button
                      key={v.id}
                      onClick={() => selectVehicle(v)}
                      className="card w-full text-left hover:bg-fw-gray-lighter transition-colors"
                    >
                      <h3 className="text-lg font-bold">&#128659; {v.vehicle_name}</h3>
                    </button>
                  ))}
                  {vehicles.length === 0 && (
                    <p className="text-gray-400 text-center">Keine Fahrzeuge für deine Feuerwehr in dieser Jagd.</p>
                  )}
                </div>
                <button
                  onClick={() => { setSelectedHunt(null); setVehicles([]); }}
                  className="mt-4 text-gray-400 hover:text-white text-sm underline"
                >
                  Andere Schnitzeljagd wählen
                </button>
              </div>
            )}
          </>
        )}
      </div>
    );
  }

  // GPS Check
  if (step === 'gps-check') {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="card max-w-md w-full text-center">
          {permissionState === 'denied' ? (
            <>
              <div className="text-6xl mb-4">&#128683;</div>
              <h2 className="text-2xl font-bold text-red-500 mb-4">GPS-Zugriff verweigert</h2>
              <p className="text-gray-400 mb-6">
                Ohne GPS-Berechtigung kann die Schnitzeljagd nicht starten.
                Bitte erlaube den GPS-Zugriff in deinen Browser-Einstellungen.
              </p>
              <button onClick={onBack} className="btn-secondary">Zurück</button>
            </>
          ) : permissionState === 'granted' && position ? (
            <>
              <div className="text-6xl mb-4">&#9989;</div>
              <h2 className="text-2xl font-bold text-green-500 mb-4">GPS aktiv</h2>
              <p className="text-gray-400 mb-6">
                Genauigkeit: ~{Math.round(position.accuracy)}m
              </p>
              <button onClick={startTracking} className="btn-primary text-xl w-full py-4">
                &#128659; Schnitzeljagd starten!
              </button>
            </>
          ) : (
            <>
              <div className="animate-spin w-12 h-12 border-4 border-fw-red border-t-transparent rounded-full mx-auto mb-4" />
              <h2 className="text-xl font-bold mb-4">GPS wird aktiviert...</h2>
              <p className="text-gray-400">Bitte erlaube den GPS-Zugriff wenn danach gefragt wird.</p>
            </>
          )}
        </div>
      </div>
    );
  }

  // Done
  if (step === 'done') {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="card max-w-md w-full text-center celebration">
          <div className="text-8xl mb-4">&#127881;</div>
          <h2 className="text-3xl font-bold text-green-500 mb-4">Geschafft!</h2>
          <p className="text-xl text-gray-300 mb-2">Alle Aufgaben erledigt!</p>
          <p className="text-gray-400 mb-6">
            {progress.completed} von {progress.total} Stationen erfolgreich abgeschlossen.
          </p>
          <button onClick={onBack} className="btn-primary">Zurück zum Menü</button>
        </div>
      </div>
    );
  }

  // Active view - Map + Task
  return (
    <div className="h-screen flex flex-col">
      {/* Warning banner */}
      <div className="bg-red-800 text-white text-center py-2 text-sm font-bold shrink-0">
        &#128308; Diese Seite MUSS offen bleiben! Browser NICHT schliessen!
      </div>

      {/* Status bar */}
      <div className="bg-fw-gray-light px-4 py-2 flex justify-between items-center text-sm shrink-0">
        <span>&#128659; {selectedVehicle?.vehicle_name}</span>
        <span className={connected ? 'text-green-400' : 'text-red-400'}>
          {connected ? '&#128994; Verbunden' : '&#128308; Getrennt'}
        </span>
        <span>Station {progress.completed + 1}/{progress.total}</span>
      </div>

      {/* Map */}
      <div className="flex-1 relative">
        <MapContainer
          center={position ? [position.latitude, position.longitude] : [47.5, 13.0]}
          zoom={15}
          onMapReady={onMapReady}
          className="h-full"
          style={{ height: '100%' }}
        />

        {/* Distance overlay */}
        {distance !== null && stationStatus === 'pending' && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 z-[1000] bg-black/80 rounded-xl px-6 py-3">
            <span className="text-2xl font-bold">
              {distance > 1000 ? `${(distance / 1000).toFixed(1)} km` : `${distance} m`}
            </span>
          </div>
        )}
      </div>

      {/* Task panel */}
      {stationStatus === 'reached' && currentStation && (
        <div className="bg-fw-gray-light border-t-4 border-fw-red p-6 shrink-0">
          <h3 className="text-lg font-bold text-fw-red mb-3">
            &#128220; Aufgabe (Station {currentStation.station_order})
          </h3>
          <p className="text-lg mb-4">{currentStation.question_text}</p>
          <div className="bg-yellow-900/50 border border-yellow-600 rounded-lg p-3 text-yellow-200 text-sm">
            &#128225; Übermittle die Lösung per FUNK an die Übungsleitung!
          </div>
          <div className="mt-3 text-center text-gray-400 animate-pulse">
            Warte auf Bestätigung der Übungsleitung...
          </div>
        </div>
      )}

      {stationStatus === 'wrong' && currentStation && (
        <div className="bg-fw-gray-light border-t-4 border-red-500 p-6 shrink-0">
          <h3 className="text-lg font-bold text-red-500 mb-3">&#10060; Antwort war falsch!</h3>
          <p className="text-lg mb-4">{currentStation.question_text}</p>
          <div className="bg-red-900/50 border border-red-600 rounded-lg p-3 text-red-200 text-sm">
            &#128225; Versuche es nochmal per FUNK!
          </div>
          <div className="mt-3 text-center text-gray-400 animate-pulse">
            Warte auf Bestätigung der Übungsleitung...
          </div>
        </div>
      )}

      {stationStatus === 'correct' && (
        <div className="bg-fw-gray-light border-t-4 border-green-500 p-6 shrink-0 text-center">
          <div className="text-4xl mb-2">&#9989;</div>
          <h3 className="text-xl font-bold text-green-500">Richtig!</h3>
          <p className="text-gray-400 mt-2">Weiter zur nächsten Station...</p>
        </div>
      )}
    </div>
  );
}
