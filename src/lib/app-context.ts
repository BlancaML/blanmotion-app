// One helper every protected page and action starts with:
// "check the user is allowed, connect to the database, make sure they have starter data".

import "server-only";
import { cache } from "react";
import { requireUser } from "./auth/session";
import { getStore } from "./data";
import { todayISO } from "./dates";
import { ensureUserSetup } from "./services/dashboard";

// `cache` means: if several parts of the same page call this, it only runs once.
export const getAppContext = cache(async () => {
  const user = await requireUser();
  const store = await getStore();
  await ensureUserSetup(store, user.id);
  return { user, store, today: todayISO() };
});
