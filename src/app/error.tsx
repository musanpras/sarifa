"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6">
      <p className="font-display text-2xl text-primary">Sarifa</p>
      <h1 className="mt-6 font-display text-4xl font-semibold">Ada yang tidak beres</h1>
      <p className="mt-2 text-muted-foreground">Halaman gagal dimuat. Coba lagi sebentar. Jika berulang, hubungi CS Sarifa.</p>
      {error.digest ? <p className="mt-2 font-mono text-xs text-muted-foreground">Kode: {error.digest}</p> : null}
      <Button className="mt-6 self-start" onClick={reset}>
        Muat ulang
      </Button>
    </main>
  );
}
