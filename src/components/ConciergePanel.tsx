"use client";

// The AI restaurant concierge panel (lunch or dinner, availability first).
// 1) Pick an AI (or Demo AI) and say what you'd like.
// 2) See 2–3 restaurants with their free times. Pick a time.
// 3) Book it yourself on the restaurant's platform, then press "Mark as Booked → Add to Planner".
//    Restaurants without online booking get a ready-made email / phone request instead.
// Nothing is booked, sent or added without you pressing the button (human-in-the-loop).

import Link from "next/link";
import { useActionState, useState, useTransition } from "react";
import {
  askConciergeAction,
  confirmReservationAction,
  setConciergeProviderAction,
  type AskState,
  type ConfirmState,
} from "@/app/(app)/planner/concierge-actions";
import { buildReservationEmail, getBookingPlatform, telLink } from "@/lib/booking";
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
  provider,
  providers,
  initialRequest,
}: {
  provider: LlmProviderId;
  providers: ConciergeProvider[];
  initialRequest?: string;
}) {
  const [request, setRequest] = useState(initialRequest ?? "");
  const [selected, setSelected] = useState<LlmProviderId>(provider);
  const [, startSaving] = useTransition();
  const [state, ask, asking] = useActionState<AskState, FormData>(askConciergeAction, null);

  const choose = (id: LlmProviderId) => {
    setSelected(id);
    // Remember the choice (it's the same setting as on the Settings page). No page reload.
    startSaving(() => setConciergeProviderAction(id));
  };

  return (
    <div className="space-y-4">
      <ModelSwitcher providers={providers} selected={selected} onChoose={choose} />

      <form
        action={(form) => {
          form.set("provider", selected);
          // Add a browser-saved key, if there is one, just for this request.
          const key = selected === "demo" ? null : readBrowserKey(selected);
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
          className="w-full rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-700"
        >
          Find table
        </SubmitButton>
      </form>

      {!asking && state && <Results state={state} />}
    </div>
  );
}

// ---------- Model switcher ----------

function ModelSwitcher({
  providers,
  selected,
  onChoose,
}: {
  providers: ConciergeProvider[];
  selected: LlmProviderId;
  onChoose: (id: LlmProviderId) => void;
}) {
  const current = providers.find((p) => p.id === selected)!;
  return (
    <div>
      <div role="radiogroup" aria-label="AI model" className="grid grid-cols-2 gap-1 rounded-xl bg-stone-100 p-1 2xl:grid-cols-4">
        {providers.map((p) => (
          <ProviderButton key={p.id} provider={p} active={p.id === selected} onChoose={onChoose} />
        ))}
      </div>
      <ProviderHint provider={current} />
    </div>
  );
}

/** green = ready to use · grey = needs a key first */
function useKeyStatus(provider: ConciergeProvider) {
  const browserKey = useStoredValue(browserKeyName(provider.id));
  const ready = provider.id === "demo" || provider.hasServerKey || Boolean(browserKey);
  return { ready, text: ready ? "Ready" : "Needs an API key" };
}

function ProviderButton({
  provider,
  active,
  onChoose,
}: {
  provider: ConciergeProvider;
  active: boolean;
  onChoose: (id: LlmProviderId) => void;
}) {
  const status = useKeyStatus(provider);
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      title={`${provider.shortLabel}: ${status.text}`}
      onClick={() => onChoose(provider.id)}
      className={`flex items-center justify-center gap-1.5 rounded-lg px-1.5 py-1.5 text-xs font-medium ${
        active ? "bg-white text-stone-900 shadow-sm" : "text-stone-500 hover:text-stone-800"
      }`}
    >
      <span
        aria-hidden
        className={`h-2 w-2 shrink-0 rounded-full ${status.ready ? "bg-emerald-500" : "bg-stone-300"}`}
      />
      <span className="truncate">{provider.shortLabel}</span>
      <span className="sr-only">({status.text})</span>
    </button>
  );
}

function ProviderHint({ provider }: { provider: ConciergeProvider }) {
  const status = useKeyStatus(provider);
  if (status.ready) return null; // nothing to say: keep the card clean
  return (
    <p className="mt-1.5 text-[11px] text-stone-500">
      {provider.shortLabel} needs an API key.{" "}
      <Link href="/settings#ai" className="underline hover:text-stone-800">Add one in Settings</Link>. Until then, Demo AI answers.
    </p>
  );
}

// ---------- Results ----------

function Results({ state }: { state: NonNullable<AskState> }) {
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
              />
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

const SOURCE_BADGE: Record<ReservationOption["source"], { text: string; className: string }> = {
  saved: { text: "Saved", className: "bg-violet-50 text-violet-700 ring-violet-200" },
  suggested: { text: "Suggestion", className: "bg-sky-50 text-sky-700 ring-sky-200" },
  requested: { text: "You asked", className: "bg-stone-100 text-stone-600 ring-stone-200" },
};

const badge = "rounded-full px-1.5 py-px text-[10px] font-medium ring-1";

function OptionCard({ option, date, partySize }: { option: ReservationOption; date: ISODate; partySize: number }) {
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
          <span className={`${badge} ${platformBadge}`}>{option.platformLabel}</span>
          <span className={`${badge} ${SOURCE_BADGE[option.source].className}`}>{SOURCE_BADGE[option.source].text}</span>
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
            // We don't know how this restaurant takes bookings, so we never show made-up times.
            <a
              href={option.mapsLink}
              target="_blank"
              rel="noopener noreferrer"
              className="flex w-full items-center justify-center rounded-xl bg-stone-900 px-4 py-2 text-sm font-semibold text-white hover:bg-stone-700"
            >
              Find a table on Google Maps ↗
            </a>
          )}
          <EmailPhoneFallback option={option} date={date} partySize={partySize} confirm={confirm} />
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
        No free tables around that time that fit your planner
        {option.hiddenSlots.length ? ` (free at ${option.hiddenSlots.join(", ")}, but those clash)` : ""}. Try another time or day.
      </p>
    );
  }

  return (
    <div className="space-y-2.5">
      <div>
        <p className="mb-1 text-[11px] font-semibold tracking-wide text-stone-500 uppercase">Free tables · {formatShort(date)}</p>
        <div role="radiogroup" aria-label={`Free times at ${option.name}`} className="flex flex-wrap gap-1.5">
          {option.slots.map((t) => (
            <button
              key={t}
              type="button"
              role="radio"
              aria-checked={slot === t}
              onClick={() => setSlot(t)}
              className={`rounded-lg border px-2.5 py-1 text-sm font-medium tabular-nums ${
                slot === t ? "border-violet-600 bg-violet-600 text-white" : "border-stone-200 bg-white text-stone-700 hover:border-violet-300"
              }`}
            >
              {t}
            </button>
          ))}
        </div>
        {option.hiddenSlots.length > 0 && (
          <p className="mt-1 text-[11px] text-stone-400">
            Also free at {option.hiddenSlots.join(", ")}, hidden because it clashes with your planner.
          </p>
        )}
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

function EmailPhoneFallback({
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
  const [time, setTime] = useState(option.requestTime);
  const draft = buildReservationEmail({ restaurant: option.name, email: option.email, date, time, partySize });
  const [body, setBody] = useState<string | null>(null); // null = use the generated text
  const [copied, setCopied] = useState(false);
  const text = body ?? draft.body;
  const mailto = `mailto:${draft.to ?? ""}?subject=${encodeURIComponent(draft.subject)}&body=${encodeURIComponent(text)}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`Subject: ${draft.subject}\n\n${text}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <details className="rounded-lg border border-amber-200 bg-amber-50/60 p-2.5 [&_summary]:cursor-pointer">
      <summary className="text-xs font-semibold text-amber-900">
        {option.platform === "phone" ? "No online booking — Request via Email / Phone" : "Or request a table by Email / Phone"}
      </summary>
      <div className="mt-2.5 space-y-2.5">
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
          {option.phone && (
            <a href={telLink(option.phone)} className="mb-0.5 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50">
              📞 Call {option.phone}
            </a>
          )}
        </div>
        <div>
          <p className="text-[11px] text-stone-500">
            To: {draft.to ?? <em>add the restaurant&apos;s email in your email app</em>} · Subject: {draft.subject}
          </p>
          <label className="sr-only" htmlFor={`req-body-${option.key}`}>Email text</label>
          <textarea
            id={`req-body-${option.key}`}
            rows={7}
            value={text}
            onChange={(e) => setBody(e.target.value)}
            className="field mt-1 font-mono text-xs"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={copy}
            className="rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
          >
            {copied ? "✓ Copied" : "📋 Copy Email"}
          </button>
          <a href={mailto} className="rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-stone-700">
            ✉️ Open in Email App
          </a>
        </div>
        <form action={confirm}>
          <ReservationFields option={option} date={date} partySize={partySize} />
          <input type="hidden" name="time" value={time} />
          <div className="grid gap-2">
            <SubmitButton
              name="status"
              value="requested"
              pendingLabel="Adding…"
              className="w-full rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              I&apos;ve sent the request → Add to Planner
            </SubmitButton>
            <SubmitButton
              name="status"
              value="booked"
              pendingLabel="Adding…"
              className="w-full rounded-xl border border-emerald-600 px-4 py-2 text-sm font-semibold text-emerald-700 hover:bg-emerald-50"
            >
              Already booked → Add to Planner
            </SubmitButton>
          </div>
        </form>
        <p className="text-[11px] leading-snug text-stone-500">
          Nothing is sent by the app: your email app opens with the text ready, and you press send.
        </p>
      </div>
    </details>
  );
}
