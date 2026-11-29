"use client";

// Settings pieces that need the browser: forms with replies, browser-saved API keys,
// notification permission and a copy button.

import { useActionState, useState, useSyncExternalStore } from "react";
import type { FormState } from "@/app/(app)/action-helpers";
import { saveAiSettingsAction, saveAlertSettingsAction } from "@/app/(app)/settings/actions";
import type { LlmProviderId, UserSettings } from "@/lib/data/types";
import { browserKeyName } from "@/lib/integrations/llm/browser-key";
import { STORAGE_EVENT, subscribeStorage, useStoredValue } from "./useBrowserStorage";
import { SubmitButton } from "./SubmitButton";

// ---------- Small browser-state hooks ----------

function notificationPermission(): NotificationPermission | "unsupported" {
  return typeof window === "undefined" || !("Notification" in window) ? "unsupported" : Notification.permission;
}

function useNotificationPermission() {
  return useSyncExternalStore(subscribeStorage, notificationPermission, () => "default" as const);
}

const Status = ({ state }: { state: FormState }) =>
  state ? (
    <p role="status" className={`text-sm ${state.ok ? "text-emerald-700" : "text-red-600"}`}>
      {state.message}
    </p>
  ) : null;

// ---------- AI provider ----------

export type ProviderOption = {
  id: LlmProviderId;
  label: string;
  description: string;
  keyEnvVar: string | null;
  defaultModel: string | null;
  keyHelpUrl: string | null;
  hasServerKey: boolean;
};

export function AiSettingsForm({ current, providers }: { current: LlmProviderId; providers: ProviderOption[] }) {
  const [state, action] = useActionState<FormState, FormData>(saveAiSettingsAction, null);
  const [selected, setSelected] = useState<LlmProviderId>(current);
  const info = providers.find((p) => p.id === selected)!;

  return (
    <div className="space-y-4">
      <form action={action} className="space-y-3">
        <fieldset className="grid gap-2 sm:grid-cols-2">
          <legend className="sr-only">AI provider</legend>
          {providers.map((p) => (
            <label
              key={p.id}
              className="flex cursor-pointer gap-3 rounded-xl border border-stone-200 p-3 has-[:checked]:border-violet-500 has-[:checked]:bg-violet-50"
            >
              <input
                type="radio"
                name="llmProvider"
                value={p.id}
                checked={selected === p.id}
                onChange={() => setSelected(p.id)}
                className="mt-1 accent-violet-600"
              />
              <span>
                <span className="block text-sm font-medium text-stone-800">{p.label}</span>
                <span className="block text-xs text-stone-500">{p.description}</span>
                {p.keyEnvVar && (
                  <span className={`mt-1 block text-[11px] ${p.hasServerKey ? "text-emerald-700" : "text-stone-400"}`}>
                    {p.hasServerKey ? `✓ Key found in .env.local (${p.keyEnvVar})` : `No ${p.keyEnvVar} in .env.local`}
                  </span>
                )}
              </span>
            </label>
          ))}
        </fieldset>
        <Status state={state} />
        <SubmitButton pendingLabel="Saving…" className="rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-700">
          Save AI provider
        </SubmitButton>
      </form>

      {info.keyEnvVar && <ApiKeyHelp provider={info} />}
    </div>
  );
}

function ApiKeyHelp({ provider }: { provider: ProviderOption }) {
  const saved = useStoredValue(browserKeyName(provider.id));
  const [draft, setDraft] = useState("");

  const save = () => {
    if (!draft.trim()) return;
    window.localStorage.setItem(browserKeyName(provider.id), draft.trim());
    window.dispatchEvent(new Event(STORAGE_EVENT));
    setDraft("");
  };
  const remove = () => {
    window.localStorage.removeItem(browserKeyName(provider.id));
    window.dispatchEvent(new Event(STORAGE_EVENT));
  };

  return (
    <div className="space-y-3 rounded-xl border border-stone-200 bg-stone-50 p-4 text-sm text-stone-600">
      <p className="font-medium text-stone-800">Adding a {provider.label} key</p>
      <div>
        <p className="mb-1">
          <strong>Option A (recommended):</strong> add this line to <code>.env.local</code> in the project folder, then restart{" "}
          <code>npm run dev</code>:
        </p>
        <pre className="overflow-x-auto rounded-lg bg-stone-900 px-3 py-2 text-xs text-stone-100">{`${provider.keyEnvVar}=paste-your-key-here`}</pre>
        {provider.defaultModel && (
          <p className="mt-1 text-xs text-stone-500">Model used: {provider.defaultModel} (change it with the matching *_MODEL setting).</p>
        )}
      </div>
      <div>
        <p className="mb-1">
          <strong>Option B:</strong> keep a key in <em>this browser only</em>. It&apos;s sent with each concierge request and never saved on the server.
        </p>
        {saved ? (
          <div className="flex items-center gap-2">
            <span className="text-emerald-700">✓ A key is saved in this browser.</span>
            <button type="button" onClick={remove} className="rounded-lg px-2 py-1 text-xs text-red-600 hover:bg-red-50">
              Remove it
            </button>
          </div>
        ) : (
          <div className="flex gap-2">
            <input
              type="password"
              autoComplete="off"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Paste API key"
              aria-label={`${provider.label} API key`}
              className="field"
            />
            <button type="button" onClick={save} className="shrink-0 rounded-xl bg-stone-900 px-3 text-sm font-medium text-white hover:bg-stone-700">
              Save in browser
            </button>
          </div>
        )}
      </div>
      {provider.keyHelpUrl && (
        <p className="text-xs">
          Get a key:{" "}
          <a href={provider.keyHelpUrl} target="_blank" rel="noopener noreferrer" className="underline">
            {new URL(provider.keyHelpUrl).hostname}
          </a>
          . Using a real AI sends your request and your saved restaurants (names, cities, ratings, notes) to {provider.label}. Your planner stays on your computer.
        </p>
      )}
    </div>
  );
}

// ---------- Alerts ----------

export function AlertSettingsForm({ settings, dayOptions }: { settings: UserSettings; dayOptions: number[] }) {
  const [state, action] = useActionState<FormState, FormData>(saveAlertSettingsAction, null);
  const permission = useNotificationPermission();

  const requestPermission = async () => {
    if (permission === "unsupported") return;
    const result = await Notification.requestPermission();
    window.dispatchEvent(new Event(STORAGE_EVENT));
    if (result === "granted") new Notification("Daily & Life Hub", { body: "Browser notifications are on. 🌿" });
  };

  const toggle = (name: keyof UserSettings, label: string, hint: string) => (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-stone-200 p-3 has-[:checked]:border-emerald-500 has-[:checked]:bg-emerald-50/60">
      <input type="checkbox" name={name} defaultChecked={Boolean(settings[name])} className="mt-1 accent-emerald-600" />
      <span>
        <span className="block text-sm font-medium text-stone-800">{label}</span>
        <span className="block text-xs text-stone-500">{hint}</span>
      </span>
    </label>
  );

  return (
    <form action={action} className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-3">
        {toggle("alertInApp", "🔔 In-app", "The bell menu at the top of every page.")}
        {toggle("alertBrowser", "💬 Browser notification", "One pop-up per day when you open the app.")}
        {toggle("alertEmailDigest", "✉️ Email digest", "A daily summary email. Preview only for now.")}
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
        <span>Browser permission:</span>
        {permission === "granted" && <span className="text-emerald-700">✓ allowed</span>}
        {permission === "denied" && <span className="text-red-600">blocked (change it in your browser&apos;s site settings)</span>}
        {permission === "unsupported" && <span>not supported in this browser</span>}
        {permission === "default" && (
          <button type="button" onClick={requestPermission} className="rounded-lg border border-stone-300 px-2 py-1 font-medium text-stone-700 hover:bg-stone-50">
            Allow notifications in this browser
          </button>
        )}
      </div>

      <div className="max-w-xs">
        <label className="label" htmlFor="alert-days">Remind me about things in the next…</label>
        <select id="alert-days" name="alertDaysAhead" defaultValue={String(settings.alertDaysAhead)} className="field">
          {dayOptions.map((d) => (
            <option key={d} value={d}>
              {d} {d === 1 ? "day" : "days"}
            </option>
          ))}
        </select>
      </div>

      <Status state={state} />
      <SubmitButton pendingLabel="Saving…" className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700">
        Save alert preferences
      </SubmitButton>
    </form>
  );
}

// ---------- Copy button ----------

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
      className="shrink-0 rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
    >
      {copied ? "Copied ✓" : label}
    </button>
  );
}
