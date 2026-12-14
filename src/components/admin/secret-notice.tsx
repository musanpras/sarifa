"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useFormState } from "./action-form";

/** Shows a one-time temporary password returned by an action. It is never stored in plain text. */
export function SecretNotice() {
  const state = useFormState();
  const [copied, setCopied] = useState(false);
  if (!state?.ok || !state.secret) return null;
  return (
    <div role="status" className="mt-3 rounded-lg border border-kunyit/50 bg-kunyit-soft p-3 text-sm">
      <p className="font-semibold">Login sementara, tampil sekali saja:</p>
      <p className="mt-1 break-all font-mono text-base">{state.secret}</p>
      <p className="mt-1 text-xs text-foreground/75">Berikan langsung ke orangnya. Password wajib diganti saat pertama masuk.</p>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="mt-2"
        onClick={async () => {
          await navigator.clipboard.writeText(state.secret!);
          setCopied(true);
        }}
      >
        {copied ? "Tersalin" : "Salin"}
      </Button>
    </div>
  );
}
