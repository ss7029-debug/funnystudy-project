"use client";

import { UserCircleIcon } from "@heroicons/react/24/outline";
import { useActionState, useEffect, useRef, useState } from "react";

import { updateAccountSettings } from "@/app/settings/actions";
import {
  INITIAL_SETTINGS_STATE,
  type PersonalInformation,
} from "@/lib/account-settings";
import { SubmitButton } from "./SubmitButton";
import styles from "./ParticipantPage.module.css";

export function SettingsForm({ initialSettings, email }: { initialSettings: PersonalInformation; email?: string }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [values, setValues] = useState({
    ...initialSettings,
    first_name: initialSettings.first_name ?? "",
    last_name: initialSettings.last_name ?? "",
  });
  const [edited, setEdited] = useState(false);
  const [state, action, pending] = useActionState(updateAccountSettings, INITIAL_SETTINGS_STATE);

  useEffect(() => {
    const form = formRef.current;
    if (!form) return;
    // Action resets run while React's synthetic handlers are paused. A native
    // listener keeps the edited fields intact on both success and validation errors.
    const preserveValues = (event: Event) => event.preventDefault();
    form.addEventListener("reset", preserveValues);
    return () => form.removeEventListener("reset", preserveValues);
  }, []);

  return (
    <form
      id="settings-form"
      ref={formRef}
      action={action}
      onSubmit={() => setEdited(false)}
      className={styles.card}
      aria-labelledby="settings-name"
    >
      <h2 id="settings-name" className={`${styles.sectionHeading} mb-4`}><UserCircleIcon aria-hidden="true" />Personal Information</h2>
      <fieldset disabled={pending} aria-labelledby="settings-name" className="min-w-0 disabled:opacity-70">
        <div className="grid gap-4 sm:grid-cols-2">
          {[
            { name: "first_name" as const, label: "First Name", autoComplete: "given-name" },
            { name: "last_name" as const, label: "Last Name", autoComplete: "family-name" },
          ].map(({ name, label, autoComplete }) => (
            <label key={name} className="block text-sm font-semibold">
              {label}
              <input
                name={name}
                autoComplete={autoComplete}
                required
                minLength={2}
                value={values[name]}
                onChange={(event) => {
                  const value = event.currentTarget.value;
                  setValues((current) => ({ ...current, [name]: value }));
                  setEdited(true);
                }}
                className={styles.input}
              />
            </label>
          ))}
        </div>
        <label className="mt-4 block text-sm font-semibold">
          Google email address
          <input type="email" readOnly value={email ?? ""} placeholder="No email address available"
            className={`${styles.input} ${styles.readOnly}`} />
        </label>
      </fieldset>

      <div className="mt-4 space-y-3">
        {!pending && !edited && state.status !== "idle" ? (
          <p
            role={state.status === "error" ? "alert" : "status"}
            className={state.status === "error" ? "text-[var(--error-text)]" : "text-[var(--foreground)]"}
          >
            {state.message}
          </p>
        ) : null}
        <SubmitButton
          pendingLabel="Saving…"
          className={`${styles.saveButton} w-full sm:w-auto`}
        >
          Save changes
        </SubmitButton>
      </div>
    </form>
  );
}
