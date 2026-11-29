// The "contract" for checking table availability.
// Phase 1: a demo provider that simulates realistic free times (no network, no key).
// Phase 2: real adapters (e.g. TheFork or SevenRooms partner APIs, Google's Reserve links)
// fulfil this same contract, and nothing else in the app has to change.
//
// Checking availability never books anything. Booking always happens on the
// restaurant's own platform, by you (human-in-the-loop).

import type { BookingPlatform } from "../../data/types";
import type { ISODate } from "../../dates";

export type BookableRestaurant = {
  key: string; // stable id, e.g. "saved:12" or "suggested:Izakaya Hoshi|Tokyo"
  name: string;
  city: string;
  platform: BookingPlatform | null;
};

export type AvailabilityRequest = { restaurant: BookableRestaurant; date: ISODate; time: string; partySize: number };

export type Availability = {
  /** false = this restaurant has no online booking: use phone / email instead. */
  online: boolean;
  /** Free start times ("HH:MM") around the requested time, earliest first. Empty when not online. */
  slots: string[];
};

export interface BookingProvider {
  readonly id: "demo";
  readonly label: string;
  checkAvailability(request: AvailabilityRequest): Promise<Availability>;
}
