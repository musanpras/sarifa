"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

export function CopyCode({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      variant="outline"
      size="sm"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(code);
          setCopied(true);
          toast.success(`Kode ${code} disalin. Tempel di checkout.`);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          toast.error("Tidak bisa menyalin. Catat kodenya manual ya.");
        }
      }}
      aria-label={`Salin kode ${code}`}
    >
      {copied ? "Tersalin" : "Salin kode"}
    </Button>
  );
}
