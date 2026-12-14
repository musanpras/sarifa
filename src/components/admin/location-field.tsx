"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Field } from "./action-form";

const MapPicker = dynamic(() => import("@/components/checkout/map-picker"), { ssr: false, loading: () => <Skeleton className="h-64 w-full rounded-lg" /> });

/** Outlet location: drag on the map or type the coordinates from Google Maps. */
export function LocationField({ lat, lng, radiusKm }: { lat: number; lng: number; radiusKm: number }) {
  const [pos, setPos] = useState({ lat, lng });
  return (
    <div className="space-y-3">
      <MapPicker outlet={pos} radiusKm={radiusKm} value={pos} onChange={setPos} />
      <div className="grid grid-cols-2 gap-3">
        <Field label="Latitude" name="lat">
          <Input id="lat" name="lat" inputMode="decimal" value={String(pos.lat)} onChange={(e) => setPos((p) => ({ ...p, lat: Number(e.target.value) || 0 }))} />
        </Field>
        <Field label="Longitude" name="lng">
          <Input id="lng" name="lng" inputMode="decimal" value={String(pos.lng)} onChange={(e) => setPos((p) => ({ ...p, lng: Number(e.target.value) || 0 }))} />
        </Field>
      </div>
      <p className="text-xs text-muted-foreground">Ketuk peta untuk memindahkan titik, atau salin koordinat dari Google Maps (tekan lama di lokasi outlet).</p>
    </div>
  );
}
