import "server-only";
import { redirect } from "next/navigation";
import type { Role } from "@/generated/prisma/enums";
import { forbidden, unauthorized } from "@/lib/errors";
import { can, homeFor, type Permission } from "./permissions";
import { getSessionUser, type SessionUser } from "./session";

/** Page guard for back-office panels. Redirects to the staff login, or to the user's own panel. */
export async function requirePanel(roles: Role[], path: string): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user || user.role === "CUSTOMER") redirect(`/staf/masuk?next=${encodeURIComponent(path)}`);
  if (user.mustChangePassword) redirect(`/staf/ganti-password?next=${encodeURIComponent(path)}`);
  if (!roles.includes(user.role)) redirect(homeFor(user.role));
  return user;
}

/** Page guard for customer pages. */
export async function requireCustomer(path: string): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect(`/masuk?next=${encodeURIComponent(path)}`);
  return user;
}

/** API / server-action guard. Throws AppError(401/403). */
export async function requirePermission(permission: Permission): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) throw unauthorized();
  if (user.mustChangePassword) throw forbidden("Ganti password sementara terlebih dahulu.");
  if (!can(user.role, permission)) throw forbidden();
  return user;
}

export async function requireRole(roles: Role[]): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) throw unauthorized();
  if (!roles.includes(user.role)) throw forbidden();
  return user;
}

/** Outlet-scoped staff can only touch their own outlet; super admins see all. */
export function assertOutletScope(user: SessionUser, outletId: string) {
  if (user.role === "SUPER_ADMIN") return;
  if (user.outletId !== outletId) throw forbidden("Data ini milik outlet lain.");
}
