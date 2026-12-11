"use client";

import { BellIcon, ChatBubbleLeftIcon, ChevronDownIcon, EnvelopeIcon, PhoneIcon } from "@heroicons/react/24/outline";
import { useActionState, useEffect, useRef, useState } from "react";

import { updateReminderPreferences } from "@/app/notification-preferences/actions";
import { INITIAL_SETTINGS_STATE, NOTIFICATION_SETTINGS, type ReminderPreferences } from "@/lib/account-settings";
import { PolicyLinks } from "./PolicyLinks";
import { SubmitButton } from "./SubmitButton";
import styles from "./ParticipantPage.module.css";

const reminderIcons = {
  notify_new_study_email: EnvelopeIcon,
  notify_new_study_sms: ChatBubbleLeftIcon,
  notify_new_study_phone_call: PhoneIcon,
};

export function ReminderPreferencesForm({ initialPreferences }: { initialPreferences: ReminderPreferences }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [values, setValues] = useState(initialPreferences);
  const [edited, setEdited] = useState(false);
  const [state, action, pending] = useActionState(updateReminderPreferences, INITIAL_SETTINGS_STATE);

  useEffect(() => {
    const form = formRef.current;
    if (!form) return;
    const preserveValues = (event: Event) => event.preventDefault();
    form.addEventListener("reset", preserveValues);
    return () => form.removeEventListener("reset", preserveValues);
  }, []);

  return (
    <form id="reminder-preferences-form" ref={formRef} action={action} onSubmit={() => setEdited(false)}
      className={styles.card} aria-labelledby="study-reminders">
      <h2 id="study-reminders" className={`${styles.sectionHeading} mb-4`}><BellIcon aria-hidden="true" />Study Reminders</h2>
      <fieldset disabled={pending} aria-labelledby="study-reminders" className="min-w-0 space-y-3 disabled:opacity-70">
        <p className="text-sm leading-6 text-[var(--muted)]">
          Email, text, and phone reminders arrive daily at noon Eastern while a public study is available for you to finish.
          Texts and phone calls require a verified phone number. You can turn off any channel here at any time.
        </p>
        <div className="space-y-3">
          {NOTIFICATION_SETTINGS.map(({ name, label }) => {
            const Icon = reminderIcons[name];
            return (
              <label key={name} className={styles.reminderRow}>
                <span className={styles.reminderLabel}><Icon aria-hidden="true" />{label}</span>
                <span className={styles.selectWrap}>
                  <select
                    name={name}
                    value={values[name] === null ? "unanswered" : values[name] ? "on" : "off"}
                    onChange={(event) => {
                      const choice = event.currentTarget.value;
                      setValues((current) => ({ ...current, [name]: choice === "unanswered" ? null : choice === "on" }));
                      setEdited(true);
                    }}
                    aria-label={label}
                    className={styles.reminderSelect}
                  >
                    <option value="unanswered">Not answered</option>
                    <option value="on">Yes</option>
                    <option value="off">No</option>
                  </select>
                  <ChevronDownIcon className={styles.selectChevron} aria-hidden="true" />
                </span>
              </label>
            );
          })}
        </div>
        <p className="text-sm leading-6 text-[var(--muted)]">Choosing Yes for Text message consents to automated study-reminder texts, at most once daily. Texts are optional. Message and data rates may apply. Reply STOP to stop texts or HELP for help.</p>
        <p className="text-sm leading-6 text-[var(--muted)]">Choosing Yes for Phone call consents to automated calls using an artificial or prerecorded voice from Humor Study, operated by Sparkling Javascript, Inc., at your verified number, at most once daily. Your phone plan may charge for calls. Choosing Yes for Email requests daily study-reminder emails. All reminders are optional and are not required to participate.</p>
        <p className="text-sm text-[var(--muted)]"><PolicyLinks participant /></p>
        <p className="text-sm leading-6 text-[var(--muted)]">Unanswered preferences will be asked about at your next login.</p>
      </fieldset>

      <div className="mt-4 space-y-3">
        {!pending && !edited && state.status !== "idle" && (
          <p role={state.status === "error" ? "alert" : "status"}
            className={state.status === "error" ? "text-[var(--error-text)]" : undefined}>
            {state.message}
          </p>
        )}
        <SubmitButton pendingLabel="Saving…" className={`${styles.saveButton} w-full sm:w-auto`}>Save changes</SubmitButton>
      </div>
    </form>
  );
}
