import type { ReactNode } from "react";

import { signOut } from "@/app/profile-actions";
import { BackLink } from "./BackLink";
import { ParticipantSidebar } from "./ParticipantSidebar";
import { FunnyStudyHeader } from "./WelcomeHome";
import welcomeStyles from "./WelcomeHome.module.css";
import styles from "./ParticipantPage.module.css";

export function ParticipantPage({ current, profile, back, id, activePolicy, children }: {
  current: "settings" | "notifications" | "policies";
  profile?: { displayName: string; email?: string | null } | null;
  back?: { href: string; label: string };
  id?: string;
  activePolicy?: string;
  children: ReactNode;
}) {
  return (
    <div id={id} className={`${welcomeStyles.palette} ${styles.page}`} data-document-page>
      <FunnyStudyHeader actions={back && <BackLink href={back.href}>{back.label}</BackLink>}>
        <ParticipantSidebar current={current} profile={profile ?? undefined} activePolicy={activePolicy} signOutAction={signOut} />
      </FunnyStudyHeader>
      <main className={styles.content}>{children}</main>
    </div>
  );
}
