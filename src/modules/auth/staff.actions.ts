"use server";

import { redirect } from "next/navigation";
import { destroySession } from "./session";

/** Staff, courier and admin sign-out lands back on the staff login. */
export async function staffLogout() {
  await destroySession();
  redirect("/staf/masuk");
}
