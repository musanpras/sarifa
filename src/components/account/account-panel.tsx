"use client";

import { useRouter } from "next/navigation";
import { useActionState, useState, useTransition } from "react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { deleteAccount, deleteAddress, logout, setMarketingConsent, updateProfile } from "@/modules/auth/account.actions";

type Address = { id: string; label: string; detail: string; landmark: string | null };

export function AccountPanel({ name, marketingConsent, addresses }: { name: string; marketingConsent: boolean; addresses: Address[] }) {
  const [state, action, saving] = useActionState(updateProfile, null);
  const [consent, setConsent] = useState(marketingConsent);
  const [pending, start] = useTransition();
  const router = useRouter();

  return (
    <>
      <section aria-labelledby="profil" className="mt-10">
        <h2 id="profil" className="font-display text-2xl">
          Profil
        </h2>
        <form action={action} className="mt-3 flex items-end gap-2">
          <div className="flex-1 space-y-1.5">
            <Label htmlFor="name">Nama</Label>
            <Input id="name" name="name" defaultValue={name} maxLength={60} required minLength={2} />
          </div>
          <Button type="submit" variant="outline" disabled={saving}>
            {saving ? "Menyimpan..." : "Simpan"}
          </Button>
        </form>
        {state ? (
          <p role="status" className={state.ok ? "mt-2 text-sm text-daun" : "mt-2 text-sm font-semibold text-destructive"}>
            {state.message}
          </p>
        ) : null}

        <div className="mt-6 flex items-start justify-between gap-4 rounded-lg border border-border bg-card p-4">
          <div>
            <Label htmlFor="consent" className="font-semibold">
              Info promo lewat WhatsApp
            </Label>
            <p className="mt-1 text-sm text-muted-foreground">Terpisah dari notifikasi status pesanan, yang tetap dikirim.</p>
          </div>
          <Switch
            id="consent"
            checked={consent}
            disabled={pending}
            onCheckedChange={(v) =>
              start(async () => {
                setConsent(v);
                const r = await setMarketingConsent(v);
                if (r.ok && r.message) toast.success(r.message);
              })
            }
          />
        </div>
      </section>

      <section aria-labelledby="alamat" className="mt-10">
        <h2 id="alamat" className="font-display text-2xl">
          Alamat tersimpan
        </h2>
        {addresses.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">Belum ada. Centang &ldquo;Simpan alamat ini&rdquo; saat checkout delivery.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {addresses.map((a) => (
              <li key={a.id} className="flex items-start justify-between gap-3 rounded-lg border border-border bg-card p-3">
                <div className="min-w-0 text-sm">
                  <p className="font-semibold">{a.label}</p>
                  <p className="text-muted-foreground">
                    {a.detail}
                    {a.landmark ? ` (${a.landmark})` : ""}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={`Hapus alamat ${a.label}`}
                  onClick={() =>
                    start(async () => {
                      const r = await deleteAddress(a.id);
                      if (r.ok) toast.success(r.message ?? "Dihapus");
                    })
                  }
                >
                  Hapus
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="keluar" className="mt-10 flex flex-col gap-2 border-t border-border pt-6 sm:flex-row">
        <h2 id="keluar" className="sr-only">
          Keluar dan hapus akun
        </h2>
        <form action={logout}>
          <Button type="submit" variant="outline" className="w-full sm:w-auto">
            Keluar
          </Button>
        </form>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="destructive">Hapus akun</Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Hapus akun Sarifa?</AlertDialogTitle>
              <AlertDialogDescription>
                Nama, nomor HP dan alamatmu dihapus. Catatan transaksi tetap disimpan tanpa identitas untuk pembukuan. Tindakan ini tidak bisa dibatalkan.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Batal</AlertDialogCancel>
              <AlertDialogAction
                className="bg-destructive text-white hover:bg-destructive/90"
                onClick={() =>
                  start(async () => {
                    const r = await deleteAccount();
                    if (r.ok) {
                      router.replace("/");
                      router.refresh();
                    } else toast.error(r.message);
                  })
                }
              >
                Hapus permanen
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </section>
    </>
  );
}
