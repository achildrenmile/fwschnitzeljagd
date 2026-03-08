import { useState, useEffect, useRef, useCallback } from 'react';
import L from 'leaflet';
import { useAuth } from '../context/AuthContext';
import { useToast } from './ui/Toast';
import MapContainer, { redIcon } from './ui/Map';

export default function HuntStationPlacer({ hunt, selectedVehicles, allVehicles, onDone, onBack }) {
  const { apiFetch } = useAuth();
  const toast = useToast();

  const [assignedQuestions, setAssignedQuestions] = useState(null);
  const [stations, setStations] = useState([]); // { hunt_vehicle_id, question_id, station_order, latitude, longitude }
  const [currentVehicleIdx, setCurrentVehicleIdx] = useState(0);
  const [currentStationIdx, setCurrentStationIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [manualLat, setManualLat] = useState('');
  const [manualLng, setManualLng] = useState('');

  const mapRef = useRef(null);
  const markersRef = useRef([]);

  // Load hunt details to get hunt_vehicles
  const [huntVehicles, setHuntVehicles] = useState([]);

  useEffect(() => {
    loadHuntData();
  }, []);

  async function loadHuntData() {
    try {
      // Get the hunt with vehicles
      const huntData = await apiFetch(`/hunts/${hunt.id}`);
      setHuntVehicles(huntData.vehicles || []);

      // Auto-assign questions
      const assigned = await apiFetch(`/hunts/${hunt.id}/auto-assign`, { method: 'POST' });
      setAssignedQuestions(assigned);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }

  const onMapReady = useCallback((map) => {
    mapRef.current = map;

    // Center on Austria
    map.setView([47.5, 13.5], 8);

    // Click to place station
    map.on('click', (e) => {
      placeStation(e.latlng.lat, e.latlng.lng);
    });
  }, []);

  function placeStation(lat, lng) {
    if (!assignedQuestions || huntVehicles.length === 0) return;

    const currentHV = huntVehicles[currentVehicleIdx];
    if (!currentHV) return;

    const hvQuestions = assignedQuestions[currentHV.id] || [];
    const currentQ = hvQuestions[currentStationIdx];
    if (!currentQ) return;

    const station = {
      hunt_vehicle_id: currentHV.id,
      question_id: currentQ.id,
      station_order: currentStationIdx + 1,
      latitude: lat,
      longitude: lng,
    };

    setStations(prev => [...prev, station]);

    // Add marker
    if (mapRef.current) {
      const marker = L.marker([lat, lng], { icon: redIcon })
        .addTo(mapRef.current)
        .bindPopup(`${currentHV.vehicle_name} - Station ${currentStationIdx + 1}`);
      markersRef.current.push(marker);
    }

    // Move to next
    const nextStationIdx = currentStationIdx + 1;
    if (nextStationIdx >= hvQuestions.length) {
      // Move to next vehicle
      const nextVehicleIdx = currentVehicleIdx + 1;
      if (nextVehicleIdx >= huntVehicles.length) {
        // All done
        toast.success('Alle Stationen platziert!');
      } else {
        setCurrentVehicleIdx(nextVehicleIdx);
        setCurrentStationIdx(0);
      }
    } else {
      setCurrentStationIdx(nextStationIdx);
    }
  }

  function placeManual() {
    const lat = parseFloat(manualLat);
    const lng = parseFloat(manualLng);
    if (isNaN(lat) || isNaN(lng)) {
      toast.error('Ungültige Koordinaten');
      return;
    }
    placeStation(lat, lng);
    setManualLat('');
    setManualLng('');
  }

  function undoLast() {
    if (stations.length === 0) return;

    setStations(prev => prev.slice(0, -1));

    // Remove marker
    const lastMarker = markersRef.current.pop();
    if (lastMarker && mapRef.current) {
      mapRef.current.removeLayer(lastMarker);
    }

    // Recalculate current position
    if (currentStationIdx > 0) {
      setCurrentStationIdx(prev => prev - 1);
    } else if (currentVehicleIdx > 0) {
      const prevHV = huntVehicles[currentVehicleIdx - 1];
      const prevQuestions = assignedQuestions[prevHV.id] || [];
      setCurrentVehicleIdx(prev => prev - 1);
      setCurrentStationIdx(prevQuestions.length - 1);
    }
  }

  async function saveStations() {
    if (stations.length === 0) {
      toast.error('Keine Stationen platziert');
      return;
    }

    try {
      await apiFetch(`/hunts/${hunt.id}/stations`, {
        method: 'POST',
        body: JSON.stringify({ stations }),
      });
      toast.success('Stationen gespeichert!');
      onDone();
    } catch (err) {
      toast.error(err.message);
    }
  }

  // Calculate total expected stations
  const totalExpected = huntVehicles.reduce((sum, hv) => {
    return sum + (assignedQuestions?.[hv.id]?.length || 0);
  }, 0);

  const allPlaced = stations.length >= totalExpected && totalExpected > 0;

  const currentHV = huntVehicles[currentVehicleIdx];
  const currentVehicleName = currentHV
    ? allVehicles.find(v => v.id === currentHV.vehicle_id)?.name || currentHV.vehicle_name
    : '';

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin w-8 h-8 border-4 border-fw-red border-t-transparent rounded-full" />
      </div>
    );
  }

  return (
    <div className="h-[calc(100vh-80px)] flex flex-col">
      <div className="shrink-0 p-4">
        <button onClick={onBack} className="text-gray-400 hover:text-white mb-2 text-sm">
          &#8592; Zurück
        </button>
        <h2 className="text-xl font-bold">Stationen platzieren</h2>
        <p className="text-gray-400 text-sm">
          Klicke auf die Karte um Stationen zu setzen.
          {stations.length}/{totalExpected} platziert.
        </p>

        {!allPlaced && currentHV && (
          <div className="mt-2 bg-fw-gray-light rounded-lg p-3">
            <p className="text-sm">
              <span className="text-fw-red font-bold">&#128659; {currentVehicleName}</span>
              {' '} &mdash; Station {currentStationIdx + 1}
            </p>
          </div>
        )}
      </div>

      {/* Map */}
      <div className="flex-1 relative mx-4">
        <MapContainer
          center={[47.5, 13.5]}
          zoom={8}
          onMapReady={onMapReady}
          className="h-full"
          style={{ height: '100%' }}
        />
      </div>

      {/* Controls */}
      <div className="shrink-0 p-4 space-y-3">
        {/* Manual coordinates */}
        <div className="flex gap-2 items-end">
          <div className="flex-1">
            <label className="text-xs text-gray-400">Breitengrad</label>
            <input
              value={manualLat}
              onChange={e => setManualLat(e.target.value)}
              className="input-field py-2 text-sm"
              placeholder="47.12345"
            />
          </div>
          <div className="flex-1">
            <label className="text-xs text-gray-400">Längengrad</label>
            <input
              value={manualLng}
              onChange={e => setManualLng(e.target.value)}
              className="input-field py-2 text-sm"
              placeholder="13.12345"
            />
          </div>
          <button
            onClick={placeManual}
            disabled={allPlaced}
            className="btn-secondary py-2 px-3 text-sm shrink-0"
          >
            Setzen
          </button>
        </div>

        <div className="flex gap-3">
          <button
            onClick={undoLast}
            disabled={stations.length === 0}
            className="btn-secondary flex-1"
          >
            &#8617; Rückgängig
          </button>
          <button
            onClick={saveStations}
            disabled={stations.length === 0}
            className="btn-primary flex-1"
          >
            {allPlaced ? '&#10003; Speichern und fertig' : `Speichern (${stations.length}/${totalExpected})`}
          </button>
        </div>
      </div>
    </div>
  );
}
