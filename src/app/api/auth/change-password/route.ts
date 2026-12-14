import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { AppError, unauthorized } from "@/lib/errors";
import { json, parseBody, route } from "@/lib/http";
import { enforce } from "@/lib/rate-limit";
import { audit } from "@/modules/admin/audit";
import { hashPassword, verifyPassword } from "@/modules/auth/password";
import { homeFor } from "@/modules/auth/permissions";
import { changePasswordSchema } from "@/modules/auth/schemas";
import { createSession, destroyAllSessions, getSessionUser } from "@/modules/auth/session";

export const POST = route(async (req: NextRequest) => {
  const user = await getSessionUser();
  if (!user || user.role === "CUSTOMER") throw unauthorized();
  const input = await parseBody(req, changePasswordSchema);
  await enforce(`pwchange:${user.id}`, 10, 900);
  const row = await db.user.findUniqueOrThrow({ where: { id: user.id } });
  if (!(await verifyPassword(row.passwordHash, input.current))) throw new AppError("Password saat ini salah.", 422, "BAD_PASSWORD");
  await db.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(input.next), mustChangePassword: false } });
  await audit({ actorId: user.id, action: "user.password_changed", entity: "User", entityId: user.id });
  // Sign out other devices, keep this one.
  await destroyAllSessions(user.id);
  await createSession({ id: user.id, role: user.role }, req.headers.get("user-agent"));
  return json({ ok: true, next: homeFor(user.role) });
});
