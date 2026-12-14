import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { route } from "@/lib/http";
import { requirePermission } from "@/modules/auth/guards";
import { getDefaultOutlet } from "@/modules/catalog/catalog.service";
import { dailyReport, reportCsv } from "@/modules/report/report.service";

export const dynamic = "force-dynamic";

/** Daily report as CSV (opens in Excel / Google Sheets). */
export const GET = route(async (req: NextRequest) => {
  const user = await requirePermission("report.view");
  const date = req.nextUrl.searchParams.get("date") ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new AppError("Tanggal tidak valid.", 422);
  const outletId = user.outletId ?? (await getDefaultOutlet()).id;
  await db.auditLog.create({ data: { actorId: user.id, action: "report.export", entity: "Report", entityId: date } });
  const csv = reportCsv(await dailyReport(outletId, date));
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="laporan-sarifa-${date}.csv"`,
      "Cache-Control": "no-store",
    },
  });
});
