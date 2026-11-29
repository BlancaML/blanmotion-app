// Demo availability: believable, repeatable free times, with no network and no key.
// The same restaurant + date always gives the same answer, so the demo (and the tests) are stable.

import type { Availability, AvailabilityRequest, BookingProvider } from "./types";

const pad = (n: number) => String(n).padStart(2, "0");
const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
const fromMinutes = (total: number) => `${pad(Math.floor(total / 60))}:${pad(total % 60)}`;

/** A tiny, fast "hash" of a string → 0…99 (FNV-1a). Not for security, just for variety. */
function score(text: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0) % 100;
}

const EARLIEST = 12 * 60;
const LATEST = 23 * 60;

export class DemoBookingProvider implements BookingProvider {
  readonly id = "demo" as const;
  readonly label = "Demo availability";

  async checkAvailability({ restaurant, date, time, partySize }: AvailabilityRequest): Promise<Availability> {
    if (!restaurant.platform || restaurant.platform === "phone") return { online: false, slots: [] };

    // Look one hour either side of the requested time, in half-hour steps.
    const wanted = toMinutes(time);
    const candidates: number[] = [];
    for (let t = wanted - 60; t <= wanted + 60; t += 30) if (t >= EARLIEST && t <= LATEST) candidates.push(t);

    // Bigger groups find fewer free tables.
    const chance = partySize > 6 ? 45 : 70;
    let free = candidates.filter((t) => score(`${restaurant.key}|${date}|${t}`) < chance);

    // Always offer at least two times (the ones closest to what you asked for).
    if (free.length < 2) {
      const closest = [...candidates].sort((a, b) => Math.abs(a - wanted) - Math.abs(b - wanted)).slice(0, 2);
      free = [...new Set([...free, ...closest])].sort((a, b) => a - b);
    }
    return { online: true, slots: free.map(fromMinutes) };
  }
}
