"use client";

import { useEffect, useMemo, useRef } from "react";
import L from "leaflet";
import { Circle, MapContainer, Marker, TileLayer, useMap, useMapEvents } from "react-leaflet";

type LatLng = { lat: number; lng: number };

// A plain CSS pin instead of Leaflet's default PNG icons (which need extra asset wiring).
const pin = L.divIcon({
  className: "",
  html: '<div style="width:28px;height:28px;border-radius:50% 50% 50% 0;background:var(--primary);transform:rotate(-45deg);border:3px solid #fff;box-shadow:0 2px 6px rgb(0 0 0/.35)"></div>',
  iconSize: [28, 28],
  iconAnchor: [14, 28],
});
const shop = L.divIcon({
  className: "",
  html: '<div style="width:16px;height:16px;border-radius:4px;background:#211a16;border:3px solid #fff;box-shadow:0 1px 4px rgb(0 0 0/.35)"></div>',
  iconSize: [16, 16],
  iconAnchor: [8, 8],
});

function ClickToPlace({ onPick }: { onPick: (p: LatLng) => void }) {
  useMapEvents({ click: (e) => onPick({ lat: e.latlng.lat, lng: e.latlng.lng }) });
  return null;
}

function FlyTo({ to }: { to: LatLng | null }) {
  const map = useMap();
  const last = useRef<string>("");
  useEffect(() => {
    if (!to) return;
    const k = `${to.lat.toFixed(5)},${to.lng.toFixed(5)}`;
    if (k === last.current) return;
    last.current = k;
    map.setView([to.lat, to.lng], Math.max(map.getZoom(), 16));
  }, [to, map]);
  return null;
}

export default function MapPicker({ outlet, radiusKm, value, onChange }: { outlet: LatLng; radiusKm: number; value: LatLng | null; onChange: (p: LatLng) => void }) {
  const center = useMemo(() => (value ? [value.lat, value.lng] : [outlet.lat, outlet.lng]) as [number, number], []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <MapContainer center={center} zoom={value ? 16 : 13} scrollWheelZoom={false} className="h-64 w-full rounded-lg border border-border" attributionControl>
      <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
      <Circle center={[outlet.lat, outlet.lng]} radius={radiusKm * 1000} pathOptions={{ color: "#b23a1e", weight: 1, fillOpacity: 0.04 }} />
      <Marker position={[outlet.lat, outlet.lng]} icon={shop} keyboard={false} title="Outlet Sarifa" />
      {value ? (
        <Marker
          position={[value.lat, value.lng]}
          icon={pin}
          draggable
          title="Lokasi antar"
          eventHandlers={{
            dragend: (e) => {
              const ll = (e.target as L.Marker).getLatLng();
              onChange({ lat: ll.lat, lng: ll.lng });
            },
          }}
        />
      ) : null}
      <ClickToPlace onPick={onChange} />
      <FlyTo to={value} />
    </MapContainer>
  );
}
