// Email digest preview ("/settings/digest"). Phase 1 shows what the email would say; nothing is sent.

import Link from "next/link";
import { Card, PageHeader } from "@/components/ui";
import { getAppContext } from "@/lib/app-context";
import { buildEmailDigest, getAlerts } from "@/lib/services/alerts";

export const metadata = { title: "Email digest preview · Daily & Life Hub" };

export default async function DigestPreviewPage() {
  const { user, store, today } = await getAppContext();
  const settings = await store.getSettings(user.id);
  const alerts = await getAlerts(store, user.id, today, settings.alertDaysAhead);
  const digest = buildEmailDigest(alerts, { email: user.email, today, settings });

  return (
    <>
      <PageHeader title="Email digest preview" subtitle="What your daily reminder email would look like.">
        <Link href="/settings#alerts" className="text-sm text-stone-500 hover:text-stone-800">← Back to settings</Link>
      </PageHeader>
      <Card>
        <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
          Preview only: no email is sent in Phase 1.{" "}
          {settings.alertEmailDigest ? "Email digest is switched on." : "Email digest is currently switched off."} Sending
          would use an email service (for example Resend) in Phase 2.
        </p>
        <pre className="overflow-x-auto rounded-xl bg-stone-50 p-4 text-sm leading-relaxed whitespace-pre-wrap text-stone-700">{digest.text}</pre>
      </Card>
    </>
  );
}
