"use client";

// The AI restaurant concierge panel (lunch or dinner, availability first).
// 1) Say what you'd like (Gemini reads it; without a key, built-in rules answer).
// 2) See 2–3 restaurants with their free times. Pick a time.
// 3) Book it yourself on the restaurant's platform, then press "Mark as Booked → Add to Planner".
//    Restaurants without online booking get a ready-made email / phone request instead.
// Nothing is booked, sent or added without you pressing the button (human-in-the-loop).

import Link from "next/link";
import { useActionState, useState } from "react";
import {
  askConciergeAction,
  confirmReservationAction,
  type AskState,
  type ConfirmState,
} from "@/app/(app)/planner/concierge-actions";
import { buildReservationEmail, getBookingPlatform, gmailComposeLink, telLink } from "@/lib/booking";
import type { LlmProviderId } from "@/lib/data/types";
import { formatShort, type ISODate } from "@/lib/dates";
import { browserKeyName, readBrowserKey } from "@/lib/integrations/llm/browser-key";
import type { ReservationOption } from "@/lib/services/concierge";
import { stars } from "@/lib/places";
import { SubmitButton } from "./SubmitButton";
import { useStoredValue } from "./useBrowserStorage";

const EXAMPLES = [
  "2 people in Barcelona this Friday at 21:00",
  "Seafood dinner in Lisbon for four tomorrow at 9pm",
  "Japanese restaurant for 5 people tomorrow in Barcelona",
  "Book Circolo Popolare for 2 on Saturday at 21:00",
  "Dinner in Tokyo for 2 next Friday at 20:00",
  "Lunch for 4 in Lisbon on Sunday at 2",
];

/** Only "is there a key?" reaches the browser: never the key, its location or the model name. */
export type ConciergeProvider = { id: LlmProviderId; shortLabel: string; hasServerKey: boolean };

export function ConciergePanel({
  gemini,
  initialRequest,
  signature,
}: {
  gemini: ConciergeProvider;
  initialRequest?: string;
  /** Your name, to sign table-request emails. */
  signature?: string;
}) {
  const [request, setRequest] = useState(initialRequest ?? "");
  const [state, ask, asking] = useActionState<AskState, FormData>(askConciergeAction, null);

  return (
    <div className="space-y-4">
      <GeminiHeader provider={gemini} />

      <form
        action={(form) => {
          form.set("provider", "gemini");
          // Add a browser-saved key, if there is one, just for this request.
          const key = readBrowserKey("gemini");
          if (key) form.set("browserKey", key);
          ask(form);
        }}
        className="space-y-2"
      >
        <label className="label" htmlFor="concierge-request">What would you like?</label>
        <textarea
          id="concierge-request"
          name="request"
          rows={2}
          maxLength={500}
          value={request}
          onChange={(e) => setRequest(e.target.value)}
          placeholder={EXAMPLES[0]}
          className="field"
        />
        <div className="flex flex-wrap gap-1.5">
          {EXAMPLES.map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => setRequest(ex)}
              className="rounded-full border border-stone-200 bg-stone-50 px-2.5 py-1 text-left text-[11px] text-stone-600 hover:bg-stone-100"
            >
              {ex}
            </button>
          ))}
        </div>
        <SubmitButton
          pendingLabel="Finding tables…"
          className="w-full rounded-xl bg-terracotta-600 px-4 py-2 text-sm font-semibold text-white hover:bg-terracotta-700"
        >
          Find table
        </SubmitButton>
      </form>

      {!asking && state && <Results state={state} signature={signature} />}
    </div>
  );
}

// ---------- Gemini ----------

/** Google's Gemini sparkle, in its blue → purple → pink gradient. */
export function GeminiLogo({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <defs>
        <linearGradient id="gemini-gradient" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#4796E3" />
          <stop offset="55%" stopColor="#9168C0" />
          <stop offset="100%" stopColor="#D96570" />
        </linearGradient>
      </defs>
      <path d="M12 1.5C12 7.3 16.7 12 22.5 12C16.7 12 12 16.7 12 22.5C12 16.7 7.3 12 1.5 12C7.3 12 12 7.3 12 1.5Z" fill="url(#gemini-gradient)" />
    </svg>
  );
}

/** "Gemini · Ready", or how to add a key (until then the built-in suggestions answer). */
function GeminiHeader({ provider }: { provider: ConciergeProvider }) {
  const browserKey = useStoredValue(browserKeyName(provider.id));
  const ready = provider.hasServerKey || Boolean(browserKey);
  return (
    <div className="flex items-center justify-between gap-2 rounded-xl bg-stone-50 px-3 py-2 ring-1 ring-stone-200">
      <span className="flex items-center gap-2 text-sm font-semibold text-stone-800">
        <GeminiLogo className="h-5 w-5" /> Gemini
      </span>
      {ready ? (
        <span className="flex items-center gap-1.5 text-[11px] text-emerald-700">
          <span aria-hidden className="h-2 w-2 rounded-full bg-emerald-500" /> Ready
        </span>
      ) : (
        <span className="text-[11px] text-stone-500">
          Needs a key: <Link href="/settings#ai" className="underline hover:text-stone-800">add it in Settings</Link>
        </span>
      )}
    </div>
  );
}

// ---------- Results ----------

function Results({ state, signature }: { state: NonNullable<AskState>; signature?: string }) {
  const { result } = state;
  return (
    <div className="space-y-2">
      {result.notices.map((n) => (
        <p key={n} className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">{n}</p>
      ))}
      {!result.ok ? (
        <p className="rounded-lg bg-stone-100 px-3 py-2 text-sm text-stone-700">{result.message}</p>
      ) : (
        <>
          <p className="text-xs text-stone-500">
            <strong className="font-medium text-stone-700">
              {formatShort(result.date)} · around {result.time} · {result.partySize} {result.partySize === 1 ? "person" : "people"}
            </strong>
          </p>
          {result.calendarNote && <p className="text-xs text-emerald-700">✓ {result.calendarNote}</p>}
          {result.warnings.map((w) => (
            <p key={w} className="text-xs text-amber-700">⚠️ {w}</p>
          ))}
          <ul className="space-y-3">
            {result.options.map((option) => (
              // A fresh key for every new search resets the card (selected time, success message).
              <OptionCard
                key={`${state.request}|${result.date}|${option.key}`}
                option={option}
                date={result.date}
                partySize={result.partySize}
                signature={signature}
              />
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

/** Where an option comes from: one of your own saved places, or a new one from Google / Gemini. */
const SOURCE_BADGE: Record<ReservationOption["source"], { text: string; title: string; className: string }> = {
  saved: { text: "❤️ Your place", title: "One of the places you saved (your own ★ rating)", className: "bg-rose-50 text-rose-700 ring-rose-200" },
  suggested: { text: "✨ New for you", title: "Not in your Places yet: found on Google / by Gemini", className: "bg-sky-50 text-sky-700 ring-sky-200" },
  requested: { text: "You asked", title: "The restaurant you named", className: "bg-stone-100 text-stone-600 ring-stone-200" },
};

const badge = "rounded-full px-1.5 py-px text-[10px] font-medium ring-1";

function OptionCard({ option, date, partySize, signature }: { option: ReservationOption; date: ISODate; partySize: number; signature?: string }) {
  const [confirmState, confirm] = useActionState<ConfirmState, FormData>(confirmReservationAction, null);
  const platformBadge = option.online || option.platform === "phone" ? getBookingPlatform(option.platform).badge : "bg-stone-50 text-stone-500 ring-stone-200";

  if (confirmState?.ok) {
    return (
      <li className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800" role="status">
        <p className="font-medium">✅ {confirmState.message}</p>
        <Link href={`/planner?date=${confirmState.date}`} className="mt-1 inline-block text-xs font-medium underline">
          See it in the planner
        </Link>
      </li>
    );
  }

  return (
    <li className="space-y-2.5 rounded-xl border border-stone-200 bg-white p-3 shadow-sm">
      <div>
        <div className="flex items-start justify-between gap-2">
          <p className="min-w-0 font-medium text-stone-900">
            🍽️ {option.name}{" "}
            {option.rating ? (
              <span className="text-sm whitespace-nowrap text-amber-500" aria-label={`Your rating: ${option.rating} out of 5 stars`}>
                {stars(option.rating)}
              </span>
            ) : null}
          </p>
          {/* One click: save the meal to the planner now, marked "not booked yet". */}
          <form action={confirm} className="shrink-0">
            <ReservationFields option={option} date={date} partySize={partySize} />
            <input type="hidden" name="time" value={option.preferredSlot ?? option.requestTime} />
            <input type="hidden" name="status" value="planned" />
            <SubmitButton
              pendingLabel="Adding…"
              className="rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 text-xs font-semibold whitespace-nowrap text-emerald-700 hover:bg-emerald-100"
            >
              + Add to Planner
              <span className="sr-only">
                : {option.name} on {formatShort(date)} at {option.preferredSlot ?? option.requestTime}, not booked yet
              </span>
            </SubmitButton>
          </form>
        </div>
        <p className="text-xs text-stone-500">
          📍 {[option.city, option.country].filter(Boolean).join(", ") || "Location unknown"}
        </p>
        <PriceAndReviews option={option} />
        <div className="mt-1.5 flex flex-wrap gap-1">
          {option.source === "saved" && option.placeId ? (
            // Opens your saved place (rating, notes, booking info) in a new tab, so these results stay here.
            <a
              href={`/places?${new URLSearchParams({ ...(option.country ? { country: option.country } : {}), city: option.city })}#place-${option.placeId}`}
              target="_blank"
              rel="noopener"
              title="See your rating, notes and details (opens Places)"
              className={`${badge} ${SOURCE_BADGE.saved.className} hover:bg-rose-100 hover:underline`}
            >
              {SOURCE_BADGE.saved.text} ↗
            </a>
          ) : (
            <span className={`${badge} ${SOURCE_BADGE[option.source].className}`} title={SOURCE_BADGE[option.source].title}>
              {SOURCE_BADGE[option.source].text}
            </span>
          )}
          {/* How it takes bookings: only when we actually know (TheFork, Google, phone…). */}
          {option.reservable ? (
            <span className={`${badge} bg-blue-50 text-blue-700 ring-blue-200`} title="Google says it takes reservations">📅 Takes reservations</span>
          ) : option.platform ? (
            <span className={`${badge} ${platformBadge}`}>{option.platformLabel}</span>
          ) : null}
        </div>
      </div>

      <ul className="space-y-0.5 text-xs text-stone-600">
        {option.reasons.map((r) => (
          <li key={r}>✓ {r}</li>
        ))}
      </ul>

      {option.online ? (
        <OnlineBooking option={option} date={date} partySize={partySize} confirm={confirm} />
      ) : (
        <>
          {option.platform !== "phone" && (
            <FindOnMaps option={option} date={date} partySize={partySize} confirm={confirm} />
          )}
          <ContactRestaurant option={option} date={date} partySize={partySize} confirm={confirm} signature={signature} />
        </>
      )}

      {confirmState && !confirmState.ok && <p className="text-sm text-red-600">{confirmState.message}</p>}
    </li>
  );
}

/** "$$$ · ★ 4.6 (1,240 Google reviews)" — or a link to the reviews on Maps when we don't have them. */
function PriceAndReviews({ option }: { option: ReservationOption }) {
  const { reviews } = option;
  return (
    <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-stone-500">
      {option.priceRange && (
        <span className="font-semibold tracking-wide text-stone-700" title="Price range">
          {option.priceRange}
          <span className="text-stone-300">{"$$$$".slice(option.priceRange.length)}</span>
        </span>
      )}
      {option.priceRange && <span aria-hidden>·</span>}
      {reviews ? (
        <span title={reviews.estimate ? `Estimated by ${reviews.source}: check the reviews on Maps` : undefined}>
          <span className="text-amber-500">★</span> {reviews.estimate ? "≈" : ""}
          {reviews.rating.toFixed(1)}
          <span className="text-stone-400">
            {" "}
            ({reviews.count ? `${reviews.count.toLocaleString("en")} ` : ""}
            {reviews.estimate ? `${reviews.source} estimate` : `${reviews.source} reviews`})
          </span>
        </span>
      ) : null}
      <a href={option.mapsLink} target="_blank" rel="noopener noreferrer" className="text-emerald-700 hover:underline">
        {reviews ? "Maps & reviews ↗" : "Reviews on Google Maps ↗"}
      </a>
    </p>
  );
}

/**
 * "Find a table on Google Maps": opens the restaurant's own Maps page (where "Reserve a table" is).
 * Only after you've opened it does the card ask "Did you book it?", to add it to your Planner as booked.
 */
function FindOnMaps({ option, date, partySize, confirm }: { option: ReservationOption; date: ISODate; partySize: number; confirm: ConfirmAction }) {
  const [opened, setOpened] = useState(false);
  return (
    <div className="space-y-2">
      <a
        href={option.mapsLink}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => setOpened(true)}
        className="flex w-full items-center justify-center rounded-xl bg-stone-900 px-4 py-2 text-sm font-semibold text-white hover:bg-stone-700"
      >
        {option.reservable ? "📅 Reserve a table on Google Maps ↗" : "Find a table on Google Maps ↗"}
      </a>
      {opened && (
        <form action={confirm} className="rounded-lg bg-emerald-50/60 p-2.5 ring-1 ring-emerald-200">
          <ReservationFields option={option} date={date} partySize={partySize} />
          <input type="hidden" name="time" value={option.requestTime} />
          <input type="hidden" name="status" value="booked" />
          <p className="mb-2 text-xs font-medium text-stone-700">Did you book a table at {option.name}?</p>
          <div className="flex flex-wrap gap-2">
            <SubmitButton pendingLabel="Adding…" className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700">
              ✅ Yes, add to Planner as booked
            </SubmitButton>
            <button type="button" onClick={() => setOpened(false)} className="rounded-lg px-3 py-1.5 text-xs font-medium text-stone-500 hover:bg-white">
              Not yet
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

/** Hidden fields the "Add to Planner" forms share. */
function ReservationFields({ option, date, partySize }: { option: ReservationOption; date: ISODate; partySize: number }) {
  return (
    <>
      {option.placeId ? (
        <input type="hidden" name="placeId" value={option.placeId} />
      ) : (
        <>
          <input type="hidden" name="name" value={option.name} />
          <input type="hidden" name="city" value={option.city} />
          <input type="hidden" name="country" value={option.country ?? ""} />
        </>
      )}
      <input type="hidden" name="date" value={date} />
      <input type="hidden" name="partySize" value={partySize} />
      <input type="hidden" name="platform" value={option.platform ?? ""} />
    </>
  );
}

type ConfirmAction = (form: FormData) => void;

function OnlineBooking({
  option,
  date,
  partySize,
  confirm,
}: {
  option: ReservationOption;
  date: ISODate;
  partySize: number;
  confirm: ConfirmAction;
}) {
  const [slot, setSlot] = useState(option.preferredSlot);

  if (option.slots.length === 0) {
    return (
      <p className="rounded-lg bg-stone-50 px-3 py-2 text-xs text-stone-600">
        No times around then fit your planner
        {option.hiddenSlots.length ? ` (${option.hiddenSlots.join(", ")} clash with it)` : ""}. Try another time or day.
      </p>
    );
  }

  return (
    <div className="space-y-2.5">
      <div>
        <p className="mb-1 text-[11px] font-semibold tracking-wide text-stone-500 uppercase">Times to try · {formatShort(date)}</p>
        <div role="radiogroup" aria-label={`Free times at ${option.name}`} className="flex flex-wrap gap-1.5">
          {option.slots.map((t) => (
            <button
              key={t}
              type="button"
              role="radio"
              aria-checked={slot === t}
              onClick={() => setSlot(t)}
              className={`rounded-lg border px-2.5 py-1 text-sm font-medium tabular-nums ${
                slot === t ? "border-terracotta-600 bg-terracotta-600 text-white" : "border-stone-200 bg-white text-stone-700 hover:border-terracotta-300"
              }`}
            >
              {t}
            </button>
          ))}
        </div>
        {option.hiddenSlots.length > 0 && (
          <p className="mt-1 text-[11px] text-stone-400">
            Also {option.hiddenSlots.join(", ")}, hidden because it clashes with your planner.
          </p>
        )}
        <p className="mt-1 text-[11px] text-stone-400">
          Suggested around your time. Live table availability isn&apos;t connected yet, so check the real free tables when you open {option.platformLabel}.
        </p>
      </div>

      {slot && (
        <>
          <a
            href={option.booking.url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex w-full items-center justify-center rounded-xl bg-stone-900 px-4 py-2 text-sm font-semibold text-white hover:bg-stone-700"
          >
            1 · Book {slot} on {option.platformLabel} ↗
          </a>
          {!option.booking.direct && (
            <p className="-mt-1.5 text-[11px] text-stone-400">
              No booking link saved for this place, so this opens a search for it. Pick {slot} for {partySize} there.
            </p>
          )}
          <form action={confirm}>
            <ReservationFields option={option} date={date} partySize={partySize} />
            <input type="hidden" name="time" value={slot} />
            <input type="hidden" name="status" value="booked" />
            <SubmitButton
              pendingLabel="Adding…"
              className="w-full rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              2 · Mark as Booked → Add to Planner
            </SubmitButton>
          </form>
          <p className="text-[11px] leading-snug text-stone-500">
            Press step 2 once {option.platformLabel} has confirmed your table. The app never books for you.
          </p>
        </>
      )}
    </div>
  );
}

/**
 * "Or contact the restaurant": 📞 call and 🌐 website (from Google), and ✉️ an email request ONLY when we know
 * the restaurant's address (Google never shares emails, so that's places you saved with one). Hidden when there's nothing.
 */
function ContactRestaurant({
  option,
  date,
  partySize,
  confirm,
  signature,
}: {
  option: ReservationOption;
  date: ISODate;
  partySize: number;
  confirm: ConfirmAction;
  signature?: string;
}) {
  const [time, setTime] = useState(option.requestTime);
  const draft = buildReservationEmail({ restaurant: option.name, email: option.email, date, time, partySize, signature });
  const [body, setBody] = useState<string | null>(null); // null = use the generated text
  const [copied, setCopied] = useState(false);
  if (!option.phone && !option.website && !draft.to) return null;

  const text = body ?? draft.body;
  const gmail = draft.to ? gmailComposeLink(draft.to, draft.subject, text) : null;
  const mailto = `mailto:${draft.to ?? ""}?subject=${encodeURIComponent(draft.subject)}&body=${encodeURIComponent(text)}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`To: ${draft.to}\nSubject: ${draft.subject}\n\n${text}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };
  const chip = "rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50";

  return (
    <details className="rounded-lg border border-amber-200 bg-amber-50/60 p-2.5 [&_summary]:cursor-pointer">
      <summary className="text-xs font-semibold text-amber-900">Or contact the restaurant</summary>
      <div className="mt-2.5 space-y-2.5">
        <div className="flex flex-wrap gap-2">
          {option.phone && (
            <a href={telLink(option.phone)} className={chip}>
              📞 Call {option.phone}
            </a>
          )}
          {option.website && (
            <a href={option.website} target="_blank" rel="noopener noreferrer" className={chip}>
              🌐 Website ↗
            </a>
          )}
        </div>

        {draft.to && (
          <div className="space-y-2 rounded-lg bg-white p-2.5 ring-1 ring-stone-200">
            <div className="flex items-end gap-2">
              <div>
                <label className="label" htmlFor={`req-time-${option.key}`}>Time to ask for</label>
                <input
                  id={`req-time-${option.key}`}
                  type="time"
                  value={time}
                  onChange={(e) => {
                    setTime(e.target.value);
                    setBody(null); // regenerate the email with the new time
                  }}
                  className="field !w-auto"
                />
              </div>
            </div>
            <p className="text-[11px] text-stone-500">
              To: <strong className="text-stone-700">{draft.to}</strong> · Subject: {draft.subject}
            </p>
            <label className="sr-only" htmlFor={`req-body-${option.key}`}>Email text</label>
            <textarea
              id={`req-body-${option.key}`}
              rows={7}
              value={text}
              onChange={(e) => setBody(e.target.value)}
              className="field font-mono text-xs"
            />
            <div className="flex flex-wrap gap-2">
              <a href={gmail!} target="_blank" rel="noopener noreferrer" className="rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-stone-700">
                ✉️ Open in Gmail ↗
              </a>
              <a href={mailto} className={chip}>
                Other email app
              </a>
              <button type="button" onClick={copy} className={chip}>
                {copied ? "✓ Copied" : "📋 Copy"}
              </button>
            </div>
            <form action={confirm}>
              <ReservationFields option={option} date={date} partySize={partySize} />
              <input type="hidden" name="time" value={time} />
              <SubmitButton
                name="status"
                value="requested"
                pendingLabel="Adding…"
                className="w-full rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
              >
                I&apos;ve sent the request → Add to Planner
              </SubmitButton>
            </form>
          </div>
        )}
      </div>
    </details>
  );
}
