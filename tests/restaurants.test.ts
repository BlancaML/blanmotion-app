// Restaurants (lunch or dinner), the concierge's dates, and the Planner's month arrows.

import { describe, expect, it } from "vitest";
import { getCategory } from "@/lib/categories";
import { restaurantFromItem } from "@/lib/booking-status";
import { formatMonth, parseMonthParam, shiftMonth } from "@/lib/dates";
import {
  chooseReservationDate,
  detectMeal,
  mealForTime,
  parseReservationRequest,
  reservationToPlannerItem,
} from "@/lib/services/concierge";

const TODAY = "2026-11-29"; // a Sunday

describe("Restaurants category", () => {
  it("is labelled Restaurants but keeps the old key, so existing dinners stay in it", () => {
    expect(getCategory("dinner")).toMatchObject({ id: "dinner", label: "Restaurants", icon: "🍽️" });
  });

  it("links both Dinner at … and Lunch at … plans to the saved restaurant", () => {
    expect(restaurantFromItem({ title: "Dinner at Yakumanka", location: "Yakumanka, Madrid" })).toEqual({ name: "Yakumanka", city: "Madrid" });
    expect(restaurantFromItem({ title: "Lunch at Robata", location: "Robata, Barcelona" })).toEqual({ name: "Robata", city: "Barcelona" });
  });
});

describe("concierge: lunch or dinner", () => {
  it("spots lunch and dinner requests", () => {
    expect(detectMeal("lunch for 4 in lisbon")).toBe("lunch");
    expect(detectMeal("brunch on saturday")).toBe("lunch");
    expect(detectMeal("seafood dinner tomorrow")).toBe("dinner");
    expect(detectMeal("a table for 2 in barcelona")).toBeNull();
  });

  it("reads lunch times as the afternoon and dinner times as the evening", () => {
    const at = (text: string) => parseReservationRequest(text, TODAY, ["Lisbon"]).time;
    expect(at("lunch for 4 in lisbon on sunday at 2")).toBe("14:00");
    expect(at("lunch at 1:30")).toBe("13:30");
    expect(at("brunch at 11")).toBe("11:00");
    expect(at("lunch at 12.30")).toBe("12:30");
    expect(at("lunch at noon")).toBe("12:00");
    expect(at("dinner at 9")).toBe("21:00");
    expect(at("dinner at 9:30")).toBe("21:30");
    expect(at("table at 20:00")).toBe("20:00");
    expect(at("lunch at 2pm")).toBe("14:00");
  });

  it("names the planner item after the meal", () => {
    expect(mealForTime("14:00")).toBe("Lunch");
    expect(mealForTime("16:59")).toBe("Lunch");
    expect(mealForTime("17:00")).toBe("Dinner");
    const place = { name: "Robata", city: "Barcelona", mapsUrl: null };
    const lunch = reservationToPlannerItem(place, { date: "2026-12-06", time: "14:00", partySize: 2, status: "planned" });
    const dinner = reservationToPlannerItem(place, { date: "2026-12-06", time: "21:00", partySize: 2, status: "planned" });
    expect(lunch.ok && lunch.value).toMatchObject({ title: "Lunch at Robata", category: "dinner", bookingStatus: "pending" });
    expect(dinner.ok && dinner.value.title).toBe("Dinner at Robata");
  });
});

describe("concierge: dates never jump a year", () => {
  it("a day without a year is the next one coming up", () => {
    const date = (text: string) => parseReservationRequest(text, TODAY, []).date;
    expect(date("dinner on 4 december")).toBe("2026-12-04");
    expect(date("dinner on december 4th")).toBe("2026-12-04");
    expect(date("lunch on 3 november")).toBe("2027-11-03"); // already passed this year
    expect(date("dinner on 4 december 2027")).toBe("2027-12-04"); // a year written out is used as is
    expect(date("dinner on 4 december, 2026")).toBe("2026-12-04");
  });

  it("our own reading of the date wins over an AI's (the December 2027 bug)", () => {
    expect(chooseReservationDate("2026-12-04", "2027-12-04", TODAY)).toBe("2026-12-04");
    // No date in the text: the AI's date is used, but only up to a year ahead and never in the past.
    expect(chooseReservationDate(null, "2026-12-10", TODAY)).toBe("2026-12-10");
    expect(chooseReservationDate(null, "2028-01-01", TODAY)).toBe(TODAY);
    expect(chooseReservationDate(null, "2026-11-01", TODAY)).toBe(TODAY);
    expect(chooseReservationDate(null, null, TODAY)).toBe(TODAY);
  });
});

describe("Planner month arrows", () => {
  it("move one month at a time, crossing years correctly", () => {
    expect(shiftMonth(2026, 11, 1)).toBe("2026-12");
    expect(shiftMonth(2026, 12, 1)).toBe("2027-01");
    expect(shiftMonth(2026, 12, -1)).toBe("2026-11");
    expect(shiftMonth(2027, 1, -1)).toBe("2026-12");
    expect(shiftMonth(2026, 12, 0)).toBe("2026-12");
    expect(shiftMonth(2026, 6, -18)).toBe("2024-12");
  });

  it("reads ?month=, ignoring impossible months instead of rolling into the next year", () => {
    expect(parseMonthParam("2026-12", "2026-11-29")).toEqual({ year: 2026, month: 12 });
    expect(parseMonthParam("2026-13", "2026-11-29")).toEqual({ year: 2026, month: 11 });
    expect(parseMonthParam("2026-00", "2026-11-29")).toEqual({ year: 2026, month: 11 });
    expect(parseMonthParam(undefined, "2026-12-04")).toEqual({ year: 2026, month: 12 });
    expect(parseMonthParam("garbage", "2026-11-29")).toEqual({ year: 2026, month: 11 });
    expect(formatMonth(2026, 12)).toBe("December 2026");
  });
});
