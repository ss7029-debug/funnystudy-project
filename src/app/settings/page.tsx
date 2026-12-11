import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ArrowRightStartOnRectangleIcon, ChevronRightIcon } from "@heroicons/react/24/outline";

import { signOut } from "@/app/profile-actions";
import { AppearanceSettings } from "@/components/AppearanceSettings";
import { ParticipantPage } from "@/components/ParticipantPage";
import { SettingsForm } from "@/components/SettingsForm";
import { SubmitButton } from "@/components/SubmitButton";
import styles from "@/components/ParticipantPage.module.css";
import type { PersonalInformation } from "@/lib/account-settings";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Settings | Humor Study" };

export default async function SettingsPage({ searchParams }: {
  searchParams?: Promise<{ section?: string | string[] }>;
}) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  if ((await searchParams)?.section === "notifications") redirect("/notification-preferences");

  const { data: personalInformation, error } = await supabase.from("profiles")
    .select("first_name, last_name").eq("id", user.id).single<PersonalInformation>();

  if (error) console.error("[Settings] load profile failed", error);
  const displayName = [personalInformation?.first_name, personalInformation?.last_name].filter(Boolean).join(" ").trim()
    || user.email || "your account";

  return (
    <ParticipantPage id="settings-root" current="settings" profile={{ displayName, email: user.email }}
      back={{ href: "/?view=progress", label: "Back to studies" }}>
      <header className="mb-5 space-y-2">
        <h1 className={styles.title}>Settings</h1>
        <p className="text-[var(--muted)]">Manage your account and personalize your experience.</p>
      </header>
      <div className="space-y-4">
        {error || !personalInformation ? (
          <div role="alert" className={`${styles.card} space-y-3`}>
            <p className="text-[var(--error-text)]">We couldn’t load your settings. Please try again.</p>
            <a href="/settings" className={`${styles.button} inline-block`}>Try again</a>
          </div>
        ) : <SettingsForm initialSettings={personalInformation} email={user.email} />}
        <AppearanceSettings />
        <section className={styles.card} aria-labelledby="account-heading">
          <h2 id="account-heading" className={styles.sectionHeading}>Account</h2>
          <form action={signOut} className="mt-3">
            <SubmitButton pendingLabel="Signing out…" className={styles.signOut}>
              <span className={styles.signOutLabel}>
                <ArrowRightStartOnRectangleIcon aria-hidden="true" />
                <span>Sign out</span>
                <ChevronRightIcon aria-hidden="true" />
              </span>
            </SubmitButton>
          </form>
        </section>
      </div>
    </ParticipantPage>
  );
}
