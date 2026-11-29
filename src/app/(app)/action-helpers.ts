// Small helpers shared by the server-action files.
// (Files marked "use server" may only export actions, so helpers live here.)

import { revalidatePath } from "next/cache";

export type FormState = { ok: boolean; message: string } | null;

/** Re-render every page so points, streaks, alerts and lists update everywhere. */
export const refreshAll = () => revalidatePath("/", "layout");

export const idFrom = (form: FormData, key = "id") => {
  const id = Number(form.get(key));
  if (!Number.isInteger(id) || id <= 0) throw new Error(`Invalid ${key}`);
  return id;
};

/** Turns form fields into a plain object of strings (ignoring files). */
export const fieldsOf = (form: FormData) =>
  Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === "string")) as Record<string, string>;
