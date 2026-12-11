import type { ReactNode } from "react";

import { ParticipantPage } from "./ParticipantPage";
import { PolicyLinks } from "./PolicyLinks";
import styles from "./ParticipantPage.module.css";

export function PolicyPage({ title, children, profile }: {
  title: string;
  children: ReactNode;
  profile?: { displayName: string; email?: string | null } | null;
}) {
  return (
    <ParticipantPage current="policies" activePolicy={title} profile={profile} back={{ href: "/", label: "Back to Humor Study" }}>
      <article className={styles.card}>
        <header className="mb-7 space-y-3 border-b border-[var(--panel-border)] pb-5">
          <h1 className={styles.title}>{title}</h1>
          <p className="text-sm text-[var(--muted)]">Effective October 4, 2026</p>
          <nav aria-label="Policies" className="text-sm font-semibold">
            <PolicyLinks participant={Boolean(profile)} current={title} />
          </nav>
        </header>
        <div className="space-y-7 text-base leading-7 [&_h2]:mb-2 [&_h2]:text-lg [&_h2]:font-bold [&_p+p]:mt-3 [&_a]:underline [&_a]:underline-offset-4 [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5">
          {children}
        </div>
      </article>
    </ParticipantPage>
  );
}
