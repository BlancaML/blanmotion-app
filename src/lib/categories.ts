// The planner categories. Each has a label, an emoji and a colour used in the UI.

export const CATEGORIES = [
  { id: "work", label: "Working Hours", icon: "💼", color: "bg-slate-100 text-slate-700 border-slate-300", dot: "bg-slate-500" },
  { id: "personal", label: "Personal Appointments", icon: "🗓️", color: "bg-indigo-50 text-indigo-700 border-indigo-200", dot: "bg-indigo-500" },
  { id: "birthday", label: "Birthdays", icon: "🎂", color: "bg-pink-50 text-pink-700 border-pink-200", dot: "bg-pink-500" },
  { id: "groceries", label: "Groceries", icon: "🛒", color: "bg-lime-50 text-lime-700 border-lime-200", dot: "bg-lime-500" },
  { id: "friends", label: "Friends Meetups", icon: "👯", color: "bg-amber-50 text-amber-700 border-amber-200", dot: "bg-amber-500" },
  { id: "meal", label: "Home Cooking", icon: "🍳", color: "bg-yellow-50 text-yellow-800 border-yellow-200", dot: "bg-yellow-500" },
  { id: "dinner", label: "Restaurants", icon: "🍽️", color: "bg-orange-50 text-orange-700 border-orange-200", dot: "bg-orange-500" },
  { id: "bills", label: "Pay Bills", icon: "💳", color: "bg-red-50 text-red-700 border-red-200", dot: "bg-red-500" },
  { id: "medical", label: "Medical Appointments", icon: "🩺", color: "bg-teal-50 text-teal-700 border-teal-200", dot: "bg-teal-500" },
  { id: "music", label: "Music Hours", icon: "🎹", color: "bg-violet-50 text-violet-700 border-violet-200", dot: "bg-violet-500" },
  { id: "concert", label: "Concerts", icon: "🎤", color: "bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200", dot: "bg-fuchsia-500" },
  { id: "trip", label: "Trips", icon: "✈️", color: "bg-sky-50 text-sky-700 border-sky-200", dot: "bg-sky-500" },
  { id: "place", label: "Places to Visit", icon: "📍", color: "bg-emerald-50 text-emerald-700 border-emerald-200", dot: "bg-emerald-500" },
  { id: "outdoor", label: "Outdoor & Nature", icon: "🥾", color: "bg-green-50 text-green-800 border-green-200", dot: "bg-green-600" },
  { id: "readings", label: "Readings", icon: "📚", color: "bg-stone-100 text-stone-700 border-stone-300", dot: "bg-stone-500" },
] as const;

export type CategoryId = (typeof CATEGORIES)[number]["id"];
export type Category = (typeof CATEGORIES)[number];

export const CATEGORY_IDS = CATEGORIES.map((c) => c.id) as CategoryId[];

export function isCategoryId(value: unknown): value is CategoryId {
  return typeof value === "string" && (CATEGORY_IDS as string[]).includes(value);
}

export function getCategory(id: string): Category {
  return CATEGORIES.find((c) => c.id === id) ?? CATEGORIES[1];
}
