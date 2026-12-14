import type { NextRequest } from "next/server";
import { json, route } from "@/lib/http";
import { AppError } from "@/lib/errors";
import { handleMidtransWebhook } from "@/modules/payment/webhook.service";
import type { MidtransStatus } from "@/modules/payment/midtrans";

/** Midtrans Payment Notification URL. Server-to-server, so no CSRF origin check; the signature is the auth. */
export const POST = route(
  async (req: NextRequest) => {
    let payload: MidtransStatus;
    try {
      payload = (await req.json()) as MidtransStatus;
    } catch {
      throw new AppError("Bad payload", 400, "BAD_JSON");
    }
    const result = await handleMidtransWebhook(payload);
    return json(result);
  },
  { csrf: false },
);
