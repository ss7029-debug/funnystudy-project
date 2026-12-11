import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { ParticipantPage } from "@/components/ParticipantPage";
import styles from "@/components/ParticipantPage.module.css";
import { NOTIFICATION_SETTINGS } from "@/lib/account-settings";
import { PhoneSettingsForm } from "@/components/PhoneSettingsForm";
import { ReminderPreferencesForm } from "@/components/ReminderPreferencesForm";
import { phoneSettingsForUser } from "@/lib/phone-settings";
import { SubmitButton } from "@/components/SubmitButton";
import { PolicyLinks } from "@/components/PolicyLinks";
import { DEMOGRAPHIC_SKIPS_COOKIE, readDemographicSkips } from "@/lib/demographic-skips";
import { buildDemographicsPath, hasPendingDemographicQuestions } from "@/lib/demographics";
import {
  fetchNotificationPreferences, notificationNextPath, NOTIFICATION_SKIPS_COOKIE, readNotificationSkips,
} from "@/lib/notification-preferences";
import { createClient } from "@/lib/supabase/server";
import { acceptNotification, declineNotification, skipNotification } from "./actions";

export const metadata: Metadata = { title: "Notification preferences | Humor Study" };

const questions = {
  notify_new_study_email: "Would you like to receive an email when a new humor study is available?",
  notify_new_study_sms: "Would you like to receive a text message when a new humor study is available?",
  notify_new_study_phone_call: "Would you like to receive a phone call when a new humor study is available?",
};

export default async function NotificationPreferencesPage({ searchParams }: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = (await searchParams) ?? {};

  const message = Array.isArray(params.message) ? params.message[0] : params.message;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  if (params.next === undefined) {
    const { profile, error } = await fetchNotificationPreferences(supabase, user.id);
    const displayName = [profile?.first_name, profile?.last_name].filter(Boolean).join(" ").trim()
      || user.email || "your account";

    return (
      <ParticipantPage id="notification-preferences-root" current="notifications" profile={{ displayName, email: user.email }}
        back={{ href: "/?view=progress", label: "Back to studies" }}>
        <header className="mb-5 space-y-2">
          <h1 className={styles.title}>Notification Preferences</h1>
          <p className="text-[var(--muted)]">Choose how you would like to hear about available studies.</p>
        </header>
        <div className={styles.notificationSections}>
          {error || !profile ? (
            <div role="alert" className={`${styles.card} space-y-3`}>
              <p className="text-[var(--error-text)]">We couldn’t load your reminder preferences. Please try again.</p>
              <a href="/notification-preferences" className={`${styles.button} inline-block`}>Try again</a>
            </div>
          ) : <ReminderPreferencesForm initialPreferences={profile} />}
          <PhoneSettingsForm initialState={phoneSettingsForUser(user)} />
        </div>
      </ParticipantPage>
    );
  }

  const next = notificationNextPath(params.next);
  const cookieStore = await cookies();
  const skipped = readNotificationSkips(cookieStore.get(NOTIFICATION_SKIPS_COOKIE)?.value, user.id);
  const { profile, pending } = await fetchNotificationPreferences(supabase, user.id, skipped);
  const question = pending[0];
  if (!question) {
    const skippedQuestionIds = readDemographicSkips(cookieStore.get(DEMOGRAPHIC_SKIPS_COOKIE)?.value, user.id);
    if (await hasPendingDemographicQuestions(supabase, user.id, skippedQuestionIds)) {
      redirect(buildDemographicsPath({ next, skippedQuestionIds }));
    }
    redirect(next);
  }
  const displayName = [profile?.first_name, profile?.last_name].filter(Boolean).join(" ").trim()
    || user.email || "your account";

  return (
    <ParticipantPage current="notifications" profile={{ displayName, email: user.email }}>
      <h1 className={`${styles.title} mb-5`}>Notification Preferences</h1>
      <section className={styles.card} aria-labelledby="notification-question">
        <p className="mb-2 font-semibold">{NOTIFICATION_SETTINGS.find(({ name }) => name === question.name)?.label}</p>
        <h2 id="notification-question" className="text-xl font-bold leading-snug">{questions[question.name]}</h2>
        <p className="mt-4 text-sm leading-6 text-[var(--muted)]">
          Reminders arrive daily at noon Eastern while an active public study is available for you to finish.
          {question.name === "notify_new_study_sms" ? " Text messages require a verified phone number in Notification Preferences. Message and data rates may apply." : ""}
          {question.name === "notify_new_study_phone_call" ? " Automated phone reminders require a verified phone number in Notification Preferences." : ""}
        </p>
        {question.name === "notify_new_study_sms" ? (
          <div className="mt-3 space-y-2 text-sm leading-6 text-[var(--muted)]">
            <p>Choosing Yes consents to automated study-reminder texts, at most once daily. Texts are optional. Reply STOP to stop texts or HELP for help.</p>
          </div>
        ) : null}
        {question.name === "notify_new_study_phone_call" ? (
          <p className="mt-3 text-sm leading-6 text-[var(--muted)]">Choosing Yes consents to automated calls using an artificial or prerecorded voice from Humor Study, operated by Sparkling Javascript, Inc., at your verified number, at most once daily. Your phone plan may charge for calls.</p>
        ) : null}
        <p className="mt-3 text-sm text-[var(--muted)]"><PolicyLinks participant /></p>
        {message ? <p role="alert" className="mt-4 text-sm text-[var(--error-text)]">{message}</p> : null}
        <form className="mt-6 grid grid-cols-2 gap-3">
          <input type="hidden" name="preference" value={question.name} />
          <input type="hidden" name="next" value={next} />
          <SubmitButton formAction={acceptNotification} pendingLabel="Saving…" className={styles.primary}>Yes</SubmitButton>
          <SubmitButton formAction={declineNotification} pendingLabel="Saving…" className={styles.button}>No</SubmitButton>
          <SubmitButton formAction={skipNotification} pendingLabel="Skipping…" className="col-span-2 rounded-xl px-5 py-3 text-sm font-semibold text-[var(--muted)]">Skip</SubmitButton>
        </form>
      </section>
    </ParticipantPage>
  );
}
