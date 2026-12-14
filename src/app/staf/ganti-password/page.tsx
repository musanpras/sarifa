import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ChangePasswordForm } from "@/components/staff/change-password-form";
import { getSessionUser } from "@/modules/auth/session";

export const metadata: Metadata = { title: "Ganti password", robots: { index: false } };

export default async function ChangePassword() {
  const user = await getSessionUser();
  if (!user || user.role === "CUSTOMER") redirect("/staf/masuk");
  return (
    <>
      <h1 className="mt-8 font-display text-3xl font-semibold">Ganti password</h1>
      <p className="mt-1 text-sm text-muted-foreground">{user.mustChangePassword ? "Password sementara harus diganti sebelum memakai panel." : `Masuk sebagai ${user.name}.`}</p>
      <ChangePasswordForm />
    </>
  );
}
