// Picks the availability provider. Phase 1 always uses the demo provider.
// Phase 2: return a real adapter here when its partner API key is set (see README → "How the real keys plug in").

import { DemoBookingProvider } from "./demo";
import type { BookingProvider } from "./types";

export function getBookingProvider(): BookingProvider {
  return new DemoBookingProvider();
}

export type { Availability, AvailabilityRequest, BookableRestaurant, BookingProvider } from "./types";
