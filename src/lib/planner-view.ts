// Which month and day the Planner shows. Plain functions (no database code), so the page and the tests share them.
//
//  • Clicking a category pill (?cat=… with no month/date) jumps to that category's next upcoming event,
//    or stays on today if there isn't one.
//  • "All" (no ?cat) shows today.
//  • The month arrows, "Today" and the day cells always send ?month / ?date, so they are never overridden.

import { isValidISODate, parseMonthParam, type ISODate } from "./dates";

export type PlannerFocus = {
  selected: ISODate;
  year: number;
  month: number;
  /** True when the view jumped to the category's next event. */
  jumped: boolean;
};

export function plannerFocus(input: {
  today: ISODate;
  category: string | undefined;
  dateParam: string | undefined;
  monthParam: string | undefined;
  /** The date of the earliest event in `category` on or after today (null if none). */
  nextEventDate: ISODate | null;
}): PlannerFocus {
  const { today, category, dateParam, monthParam, nextEventDate } = input;
  const fromPill = Boolean(category) && !dateParam && !monthParam;
  if (fromPill && nextEventDate && nextEventDate >= today) {
    return { selected: nextEventDate, ...parseMonthParam(nextEventDate.slice(0, 7), nextEventDate), jumped: true };
  }
  const selected = isValidISODate(dateParam) ? dateParam : today;
  return { selected, ...parseMonthParam(monthParam, selected), jumped: false };
}

/** Link for a category pill: just the category, so the page can jump to its next event. "All" (undefined) → today. */
export function categoryPillHref(category: string | undefined) {
  return category ? `/planner?cat=${encodeURIComponent(category)}` : "/planner";
}
