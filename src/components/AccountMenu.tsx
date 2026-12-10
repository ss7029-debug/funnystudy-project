"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeftIcon,
  Cog6ToothIcon,
  ComputerDesktopIcon,
  MoonIcon,
  SunIcon,
  UserCircleIcon,
  ChevronDownIcon,
} from "@heroicons/react/24/solid";

import categoryStyles from "./CategoryPage.module.css";

import { useTheme } from "./theme/ThemeProvider";
import { SubmitButton } from "./SubmitButton";

export function AccountMenu({
  displayName,
  email,
  signOutAction,
  showProgressBack = false,
}: {
  displayName: string;
  email?: string | null;
  signOutAction: () => Promise<void>;
  showProgressBack?: boolean;
}) {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const buttonId = "account-menu-button";
  const panelId = "account-menu-panel";

  useEffect(() => {
    const onClickAway = (event: MouseEvent) => {
      if (!menuRef.current) return;
      if (menuRef.current.contains(event.target as Node)) return;
      setOpen(false);
    };

    const onEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && document.getElementById(panelId)) {
        setOpen(false);
        document.getElementById(buttonId)?.focus();
      }
    };

    document.addEventListener("mousedown", onClickAway);
    document.addEventListener("keydown", onEscape);
    return () => {
      document.removeEventListener("mousedown", onClickAway);
      document.removeEventListener("keydown", onEscape);
    };
  }, []);

  const menu = (
    <div
      id="account-menu-root"
      ref={menuRef}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOpen(false);
      }}
      className={showProgressBack ? `account-menu-position ${categoryStyles.account}` : "account-menu-position"}
      style={showProgressBack ? { position: "relative", inset: "auto", padding: 0, minWidth: 0 } : undefined}
    >
      <button
        id={buttonId}
        type="button"
        aria-label={open ? "Close account menu" : "Open account menu"}
        aria-expanded={open}
        aria-controls={panelId}
        className="account-menu-trigger"
        onClick={() => setOpen((prev) => !prev)}
      >
        <UserCircleIcon width={20} height={20} style={{ width: 20, height: 20, flexShrink: 0 }} aria-hidden />
        <span>Account</span>
        <ChevronDownIcon width={16} height={16} style={{ width: 16, height: 16, flexShrink: 0, transform: open ? "rotate(180deg)" : undefined }} aria-hidden />
      </button>

      {open ? (
        <div
          id={panelId}
          role="region"
          aria-labelledby={buttonId}
          className="interaction-menu absolute top-full mt-2 right-0 max-h-[calc(100svh-7rem)] w-72 max-w-[calc(100vw-2rem)] overflow-y-auto overscroll-contain rounded-2xl border border-[var(--menu-border)] bg-[var(--menu-surface)] p-4 text-[var(--foreground)] shadow-2xl backdrop-blur-lg"
        >
          <div id="account-menu-meta" className="space-y-1">
            <p className="text-xs uppercase tracking-[0.15em] text-[var(--soft)]">
              Signed in as
            </p>
            <p className="break-words text-sm font-semibold">{displayName}</p>
            {email ? (
              <p className="break-words text-xs text-[var(--soft)]">{email}</p>
            ) : null}
          </div>
          <div id="account-menu-theme" className="mt-5 space-y-2">
            <p className="text-[11px] uppercase tracking-[0.2em] text-[var(--soft)]">
              Theme
            </p>
            <div id="account-menu-theme-options" className="flex items-center gap-3">
              {[
                {
                  id: "system" as const,
                  label: "System default",
                  icon: <ComputerDesktopIcon className="h-4 w-4" aria-hidden />,
                },
                {
                  id: "light" as const,
                  label: "Light mode",
                  icon: <SunIcon className="h-4 w-4" aria-hidden />,
                },
                {
                  id: "dark" as const,
                  label: "Dark mode",
                  icon: <MoonIcon className="h-4 w-4" aria-hidden />,
                },
              ].map((option) => {
                const selected = theme === option.id;
                const accessibleLabel =
                  theme === "system" && option.id === "system"
                    ? `${option.label} (auto ${resolvedTheme})`
                    : option.label;

                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-label={accessibleLabel}
                    aria-pressed={selected}
                    className={`flex h-11 w-11 items-center justify-center rounded-xl border text-[var(--foreground)] transition hover:-translate-y-0.5 ${
                      selected
                        ? "border-[var(--accent-strong)] bg-[var(--surface-muted)] shadow-[0_14px_36px_-16px_rgba(245,158,11,0.5)]"
                        : "border-[var(--panel-border)] bg-[var(--surface-muted)]"
                    }`}
                    onClick={() => setTheme(option.id)}
                  >
                    {option.icon}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="mt-5 space-y-2">
            <Link
              href="/settings"
              prefetch={false}
              onClick={() => setOpen(false)}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--panel-border)] bg-[var(--surface-muted)] px-4 py-2 text-sm font-semibold text-[var(--foreground)] transition hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-strong)]"
            >
              <Cog6ToothIcon className="h-4 w-4" aria-hidden />
              Settings
            </Link>
            <form action={signOutAction}>
              <SubmitButton
                pendingLabel="Signing out…"
                className="w-full rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--accent-contrast)] shadow-lg shadow-[0_12px_32px_-14px_rgba(245,158,11,0.45)] transition hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-strong)]"
              >
                Sign out
              </SubmitButton>
            </form>
            <Link
              href="/terms"
              prefetch={false}
              onClick={() => setOpen(false)}
              className="block rounded-lg px-3 py-2 text-center text-sm text-[var(--muted)] underline underline-offset-4"
            >
              Policies &amp; terms
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );

  return showProgressBack ? (
    <nav className={`account-navigation ${categoryStyles.navigation}`} aria-label="Participant navigation"
      style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flex: "0 0 auto", position: "relative", inset: "auto", height: "auto", minHeight: 0, width: "100%", boxSizing: "border-box" }}>
      <Link href="/?view=progress" prefetch={false} className="progress-back">
        <ArrowLeftIcon width={18} height={18} aria-hidden="true" />Back to My Progress
      </Link>
      {menu}
    </nav>
  ) : menu;
}
