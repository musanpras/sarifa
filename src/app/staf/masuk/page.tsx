import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { StaffLoginForm } from "@/components/staff/staff-login-form";
import { homeFor } from "@/modules/auth/permissions";
import { getSessionUser } from "@/modules/auth/session";

export const metadata: Metadata = { title: "Masuk staf", robots: { index: false } };

export default async function StaffLogin({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const user = await getSessionUser();
  if (user && user.role !== "CUSTOMER") redirect(user.mustChangePassword ? "/staf/ganti-password" : homeFor(user.role));
  const safe = next && next.startsWith("/") && !next.startsWith("//") ? next : null;
  return (
    <>
      <h1 className="mt-8 font-display text-3xl font-semibold">Masuk</h1>
      <StaffLoginForm next={safe} />
    </>
  );
}
