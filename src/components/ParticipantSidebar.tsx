"use client";

import { useId, useRef, useState } from "react";
import Link from "next/link";
import {
  BellIcon, ChartBarIcon, Cog6ToothIcon, DocumentTextIcon, HomeIcon,
  InformationCircleIcon,
} from "@heroicons/react/24/outline";
import { SunIcon, UserCircleIcon } from "@heroicons/react/24/solid";
import { policies } from "./PolicyLinks";
import { SubmitButton } from "./SubmitButton";
import { THEME_OPTIONS } from "./theme/ThemeSelector";
import { useTheme } from "./theme/ThemeProvider";
import styles from "./ParticipantSidebar.module.css";

const destinations = [
  { id: "home", label: "Home", href: "/", icon: HomeIcon },
  { id: "about", label: "About FunnyStudy", href: "/about", icon: InformationCircleIcon },
  { id: "progress", label: "My Progress", href: "/?view=progress", icon: ChartBarIcon },
  { id: "notifications", label: "Notification Preferences", href: "/notification-preferences", icon: BellIcon },
  { id: "settings", label: "Settings", href: "/settings", icon: Cog6ToothIcon },
  { id: "policies", label: "Policies & Terms", href: "/terms?view=participant", icon: DocumentTextIcon },
] as const;

function Hamburger() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 6h20M2 12h20M2 18h20" /></svg>;
}

export function ParticipantSidebar({ current, displayName, email, profile, activePolicy, signOutAction }: {
  current: (typeof destinations)[number]["id"];
  displayName?: string;
  profile?: { displayName: string; email?: string | null };
  email?: string | null;
  activePolicy?: string;
  signOutAction: () => Promise<void>;
}) {
  const account = profile ?? (displayName ? { displayName, email } : undefined);
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [panel, setPanel] = useState<"profile" | "theme" | null>(null);
  const { theme, resolvedTheme, setTheme } = useTheme();

  function openMenu() {
    dialog.current?.showModal();
    setOpen(true);
  }

  function closeMenu() {
    dialog.current?.close();
  }

  function handleClose() {
    setOpen(false);
    setPanel(null);
    trigger.current?.focus();
  }

  return (
    <div className={styles.navigation} data-participant-nav="inline">
      <button ref={trigger} type="button" className={styles.menuButton} aria-label="Open navigation"
        aria-haspopup="dialog" aria-expanded={open} aria-controls={id} onClick={openMenu}>
        <Hamburger />
      </button>
      <dialog ref={dialog} id={id} className={styles.dialog} aria-label="Navigation menu"
        onClose={handleClose} onClick={(event) => { if (event.target === event.currentTarget) closeMenu(); }}>
        <div className={styles.drawer}>
          <button type="button" className={styles.menuButton} aria-label="Close navigation" onClick={closeMenu}>
            <Hamburger />
          </button>
          <nav className={styles.links} aria-label="Participant navigation">
            {account ? destinations.map(({ id: page, label, href, icon: Icon }) => (
              <Link key={page} href={href} prefetch={false} aria-current={current === page ? "page" : undefined} onClick={closeMenu}>
                <Icon aria-hidden="true" />
                {label}
              </Link>
            )) : policies.map(({ href, label }) => (
              <Link key={href} href={href} prefetch={false} aria-current={activePolicy === label ? "page" : undefined} onClick={closeMenu}>
                <DocumentTextIcon aria-hidden="true" />
                {label}
              </Link>
            ))}
          </nav>
          <div className={styles.footer}>
            <div className={styles.utilities}>
              {account && <button type="button" aria-label="Profile" aria-controls={`${id}-profile`} aria-expanded={panel === "profile"}
                onClick={() => setPanel(panel === "profile" ? null : "profile")}>
                <UserCircleIcon aria-hidden="true" />
              </button>}
              <button type="button" aria-label="Theme" aria-controls={`${id}-theme`} aria-expanded={panel === "theme"}
                onClick={() => setPanel(panel === "theme" ? null : "theme")}>
                <SunIcon aria-hidden="true" />
              </button>
            </div>
            {account && <div id={`${id}-profile`} hidden={panel !== "profile"} className={styles.panel}>
              <div>Signed in as</div>
              <strong>{account.displayName}</strong>
              {account.email && <div>{account.email}</div>}
              <form action={signOutAction}>
                <SubmitButton pendingLabel="Signing out…" className={styles.signOut}>Sign out</SubmitButton>
              </form>
            </div>}
            <div id={`${id}-theme`} hidden={panel !== "theme"} className={styles.panel}>
              <div role="group" aria-label="Theme" className={styles.themeOptions}>
                {THEME_OPTIONS.map(({ id: option, label, icon }) => (
                  <button type="button" key={option} aria-pressed={theme === option}
                    aria-label={theme === "system" && option === "system" ? `System (auto ${resolvedTheme})` : label}
                    onClick={() => setTheme(option)}>
                    {icon}{label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </dialog>
    </div>
  );
}
