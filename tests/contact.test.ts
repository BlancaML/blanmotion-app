// Contacting / booking a restaurant from the concierge: Google's phone, website and "takes reservations",
// and email requests only when we know the address (opened in Gmail, signed with your name).

import { describe, expect, it } from "vitest";
import { buildReservationEmail, gmailComposeLink } from "@/lib/booking";
import { GooglePlacesProvider } from "@/lib/integrations/places/google";

describe("Google Places details for booking", () => {
  it("doesn't ask Google for the pricier details, but reads them if Google sends them (never an email: Google has none)", async () => {
    let mask = "";
    const fetch = (async (_url: string, init: RequestInit) => {
      mask = (init.headers as Record<string, string>)["X-Goog-FieldMask"];
      return Response.json({
        places: [
          {
            id: "abc",
            displayName: { text: "Sihi mama dumpling" },
            formattedAddress: "Av. Alm. Reis 19A, 1150-019 Lisboa, Portugal",
            rating: 4.9,
            userRatingCount: 3373,
            googleMapsUri: "https://maps.google.com/?cid=123",
            primaryType: "chinese_restaurant",
            internationalPhoneNumber: "+351 21 886 1943",
            websiteUri: "https://example.com/sihi",
            reservable: true,
          },
        ],
      });
    }) as unknown as typeof globalThis.fetch;
    const [place] = await new GooglePlacesProvider({ apiKey: "k", fetch }).search("dumplings", { city: "Lisboa" });
    expect(mask).not.toContain("places.internationalPhoneNumber");
    expect(mask).not.toContain("places.websiteUri");
    expect(mask).not.toContain("places.reservable");
    expect(place).toMatchObject({ phone: "+351 21 886 1943", website: "https://example.com/sihi", reservable: true, email: null, mapsUrl: "https://maps.google.com/?cid=123" });
  });
});

describe("table-request emails", () => {
  const base = { restaurant: "Casa Verdura", date: "2026-12-18", time: "21:00", partySize: 6 };

  it("opens Gmail with the address, subject and text filled in, signed with your name", () => {
    const email = buildReservationEmail({ ...base, email: "hola@casaverdura.example", signature: "Blanca" });
    expect(email.to).toBe("hola@casaverdura.example");
    expect(email.body.trim().endsWith("Thank you very much,\nBlanca")).toBe(true);
    expect(email.body).not.toContain("[Your");
    expect(email.gmail).toBe(gmailComposeLink("hola@casaverdura.example", email.subject, email.body));
    const url = new URL(email.gmail!);
    expect(url.origin + url.pathname).toBe("https://mail.google.com/mail/");
    expect(Object.fromEntries(url.searchParams)).toMatchObject({ view: "cm", to: "hola@casaverdura.example", su: "Table request: 6 people, Friday 18 December at 21:00" });
  });

  it("without an address there's no Gmail link (Google never gives restaurant emails)", () => {
    const email = buildReservationEmail({ ...base, email: null });
    expect(email.to).toBeNull();
    expect(email.gmail).toBeNull();
  });
});
