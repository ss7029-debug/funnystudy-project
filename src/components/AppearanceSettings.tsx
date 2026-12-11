"use client";

import { CheckIcon, SwatchIcon } from "@heroicons/react/24/outline";

import { useTheme } from "./theme/ThemeProvider";
import { THEME_OPTIONS } from "./theme/ThemeSelector";
import styles from "./ParticipantPage.module.css";

const appearanceOptions = [...THEME_OPTIONS.filter(({ id }) => id !== "system"), ...THEME_OPTIONS.filter(({ id }) => id === "system")];

export function AppearanceSettings() {
  const { theme, setTheme } = useTheme();

  return (
    <section className={styles.card} aria-labelledby="appearance-heading">
      <h2 id="appearance-heading" className={styles.sectionHeading}><SwatchIcon aria-hidden="true" />Appearance</h2>
      <p className="mt-2 text-sm text-[var(--muted)]">Choose how FunnyStudy looks on your device.</p>
      <div className={styles.appearanceOptions} role="group" aria-labelledby="appearance-heading">
        {appearanceOptions.map(({ id, label, icon }) => (
          <button key={id} type="button" data-appearance={id} className={styles.appearanceOption}
            aria-pressed={theme === id} onClick={() => setTheme(id)}>
            {icon}
            <span>{label}</span>
            {theme === id && <CheckIcon className={styles.appearanceCheck} aria-hidden="true" />}
          </button>
        ))}
      </div>
    </section>
  );
}
