import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { clientIp, json, parseBody, route } from "@/lib/http";
import { enforce } from "@/lib/rate-limit";
import { verifyPassword } from "@/modules/auth/password";
import { homeFor } from "@/modules/auth/permissions";
import { staffLoginSchema } from "@/modules/auth/schemas";
import { createSession } from "@/modules/auth/session";

export const POST = route(async (req: NextRequest) => {
  const { identifier, password } = await parseBody(req, staffLoginSchema);
  const id = identifier.toLowerCase();
  await enforce(`login:ip:${clientIp(req)}`, 20, 900, "Terlalu banyak percobaan masuk. Coba lagi 15 menit lagi.");
  await enforce(`login:id:${id}`, 8, 900, "Terlalu banyak percobaan untuk akun ini. Coba lagi 15 menit lagi.");

  const user = await db.user.findFirst({ where: { OR: [{ email: id }, { username: id }], role: { not: "CUSTOMER" } } });
  const ok = await verifyPassword(user?.passwordHash, password);
  if (!user || !ok || !user.isActive || user.deletedAt) throw new AppError("Email/username atau password salah.", 401, "BAD_CREDENTIALS");

  await createSession(user, req.headers.get("user-agent"));
  const next = user.mustChangePassword ? "/staf/ganti-password" : homeFor(user.role);
  return json({ ok: true, next });
});
