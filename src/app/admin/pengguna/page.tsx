import type { Metadata } from "next";
import { ActionForm, ConfirmAction, Field, SubmitButton } from "@/components/admin/action-form";
import { SecretNotice } from "@/components/admin/secret-notice";
import { PageHeader, Panel, Pill, Select } from "@/components/admin/ui";
import { Input } from "@/components/ui/input";
import { db } from "@/lib/db";
import { formatPhone } from "@/lib/phone";
import { formatDateTime } from "@/lib/time";
import { changeStaffRole, createStaff, resetStaffPassword, setStaffActive } from "@/modules/admin/user.actions";
import { requirePanel } from "@/modules/auth/guards";
import { ROLE_LABEL } from "@/modules/auth/permissions";

export const metadata: Metadata = { title: "Pengguna" };
export const dynamic = "force-dynamic";

const ROLES = ["STAFF", "COURIER", "OUTLET_ADMIN", "SUPER_ADMIN"] as const;
const ROLE_HINT = {
  STAFF: "Memproses antrean, menandai stok habis.",
  COURIER: "Melihat dan mengantar pesanan yang ditugaskan.",
  OUTLET_ADMIN: "Menu, pengaturan, laporan, refund, setoran.",
  SUPER_ADMIN: "Semua akses, termasuk voucher dan pengguna.",
} as const;

export default async function Users() {
  const me = await requirePanel(["SUPER_ADMIN"], "/admin/pengguna");
  const users = await db.user.findMany({
    where: { role: { not: "CUSTOMER" }, deletedAt: null },
    orderBy: [{ isActive: "desc" }, { role: "asc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      username: true,
      email: true,
      phone: true,
      role: true,
      isActive: true,
      mustChangePassword: true,
      createdAt: true,
      sessions: { orderBy: { createdAt: "desc" }, take: 1, select: { createdAt: true } },
    },
  });

  return (
    <div>
      <PageHeader title="Pengguna" description="Akun staf, kurir dan admin. Pelanggan masuk lewat OTP dan tidak tampil di sini." />
      <div className="grid gap-4 xl:grid-cols-[1fr_360px]">
        <div className="space-y-3">
          {users.map((u) => (
            <Panel key={u.id}>
              <div className="flex flex-wrap items-start gap-3">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">
                    {u.name} {u.id === me.id ? <span className="text-sm font-normal text-muted-foreground">(kamu)</span> : null}
                  </p>
                  <p className="text-sm text-muted-foreground">{[u.username, u.email, u.phone ? formatPhone(u.phone) : null].filter(Boolean).join(" · ")}</p>
                  <p className="text-xs text-muted-foreground">Terakhir masuk: {u.sessions[0] ? formatDateTime(u.sessions[0].createdAt) : "belum pernah"}</p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Pill tone="ink">{ROLE_LABEL[u.role]}</Pill>
                  {!u.isActive ? <Pill tone="bad">Nonaktif</Pill> : null}
                  {u.mustChangePassword ? <Pill tone="warn">Password sementara</Pill> : null}
                </div>
              </div>
              {u.id !== me.id ? (
                <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-border pt-3">
                  <ActionForm action={changeStaffRole.bind(null, u.id)} className="flex items-end gap-2">
                    <Field label="Peran" name="role" id={`role-${u.id}`}>
                      <Select id={`role-${u.id}`} name="role" defaultValue={u.role} className="w-44">
                        {ROLES.map((r) => (
                          <option key={r} value={r}>
                            {ROLE_LABEL[r]}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <SubmitButton variant="outline">Ubah</SubmitButton>
                  </ActionForm>
                  <ConfirmAction
                    action={resetStaffPassword.bind(null, u.id)}
                    label="Reset password"
                    title={`Reset password ${u.name}?`}
                    description="Password sementara baru dibuat dan akun ini keluar dari semua perangkat."
                    confirmLabel="Reset"
                  >
                    <SecretNotice />
                  </ConfirmAction>
                  <ConfirmAction
                    action={setStaffActive.bind(null, u.id)}
                    fields={{ isActive: String(!u.isActive) }}
                    label={u.isActive ? "Nonaktifkan" : "Aktifkan"}
                    title={u.isActive ? `Nonaktifkan ${u.name}?` : `Aktifkan ${u.name}?`}
                    description={u.isActive ? "Akun tidak bisa masuk dan langsung keluar dari semua perangkat. Riwayat tetap tersimpan." : "Akun bisa masuk lagi dengan password terakhirnya."}
                    confirmLabel={u.isActive ? "Nonaktifkan" : "Aktifkan"}
                    variant={u.isActive ? "destructive" : "outline"}
                  />
                </div>
              ) : null}
            </Panel>
          ))}
        </div>

        <Panel title="Tambah akun" className="h-fit">
          <ActionForm action={createStaff} className="space-y-3" resetOnSuccess>
            <Field label="Nama" name="name" id="new-name">
              <Input id="new-name" name="name" maxLength={80} />
            </Field>
            <Field label="Username" name="username" id="new-username" hint="Dipakai untuk masuk.">
              <Input id="new-username" name="username" maxLength={30} autoCapitalize="none" autoComplete="off" />
            </Field>
            <Field label="Peran" name="role" id="new-role">
              <Select id="new-role" name="role" defaultValue="STAFF">
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABEL[r]}: {ROLE_HINT[r]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Nomor HP" name="phone" id="new-phone" hint="Opsional. Untuk kurir agar mudah dihubungi.">
              <Input id="new-phone" name="phone" inputMode="tel" />
            </Field>
            <Field label="Email" name="email" id="new-email" hint="Opsional. Bisa dipakai untuk masuk.">
              <Input id="new-email" name="email" type="email" />
            </Field>
            <SubmitButton className="w-full">Buat akun</SubmitButton>
            <SecretNotice />
          </ActionForm>
        </Panel>
      </div>
    </div>
  );
}
