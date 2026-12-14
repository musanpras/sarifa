import type { Metadata } from "next";
import { ActionForm, Field, SubmitButton } from "@/components/admin/action-form";
import { PageHeader, Panel, Pill } from "@/components/admin/ui";
import { EmptyState, Price } from "@/components/site/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatTime, wibDateKey } from "@/lib/time";
import { adminOutletId } from "@/modules/admin/action-utils";
import { settleCash } from "@/modules/admin/settlement.actions";
import { requirePanel } from "@/modules/auth/guards";
import { ADMIN_ROLES } from "@/modules/auth/permissions";
import { dailyReport } from "@/modules/report/report.service";

export const metadata: Metadata = { title: "Setoran kurir" };
export const dynamic = "force-dynamic";

export default async function Settlements({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const user = await requirePanel(ADMIN_ROLES, "/admin/setoran");
  const sp = await searchParams;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(sp.date ?? "") ? sp.date! : wibDateKey(new Date());
  const report = await dailyReport(await adminOutletId(user), date);
  const rows = report.cashByCourier.filter((c) => c.courierId);

  return (
    <div>
      <PageHeader title="Setoran tunai kurir" description="Tunai dari pesanan delivery bayar di tempat, dihitung dari waktu kurir menandai uang diterima.">
        <form className="flex gap-2">
          <Input type="date" name="date" defaultValue={date} aria-label="Tanggal" className="w-44" />
          <Button type="submit" variant="ink">
            Lihat
          </Button>
        </form>
      </PageHeader>
      {rows.length === 0 ? (
        <EmptyState title="Tidak ada tunai di tanggal ini" body="Belum ada pesanan delivery bayar di tempat yang uangnya diterima kurir." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {rows.map((c) => {
            const gap = c.settled != null ? c.settled - c.expected : null;
            return (
              <Panel
                key={c.courierId}
                title={c.name}
                description={`${c.orders} pesanan tunai`}
                actions={c.settled == null ? <Pill tone="warn">Belum setor</Pill> : gap === 0 ? <Pill tone="ok">Sesuai</Pill> : <Pill tone="bad">Selisih</Pill>}
              >
                <dl className="space-y-1 text-sm">
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">Harus disetor</dt>
                    <dd>
                      <Price amount={c.expected} className="font-semibold" />
                    </dd>
                  </div>
                  {c.settled != null ? (
                    <div className="flex justify-between">
                      <dt className="text-muted-foreground">Disetor {c.settledAt ? `pukul ${formatTime(c.settledAt)}` : ""}</dt>
                      <dd>
                        <Price amount={c.settled} />
                      </dd>
                    </div>
                  ) : null}
                </dl>
                <ActionForm action={settleCash.bind(null, c.courierId!, date)} className="mt-4 space-y-3 border-t border-border pt-4">
                  <Field label="Nominal diterima (Rp)" name="settledAmount" id={`amt-${c.courierId}`}>
                    <Input id={`amt-${c.courierId}`} name="settledAmount" inputMode="numeric" defaultValue={String(c.settled ?? c.expected)} />
                  </Field>
                  <Field label="Catatan" name="note" id={`note-${c.courierId}`}>
                    <Input id={`note-${c.courierId}`} name="note" maxLength={200} placeholder="Opsional" />
                  </Field>
                  <SubmitButton variant={c.settled == null ? "default" : "outline"} className="w-full">
                    {c.settled == null ? "Catat setoran" : "Perbarui setoran"}
                  </SubmitButton>
                </ActionForm>
              </Panel>
            );
          })}
        </div>
      )}
    </div>
  );
}
