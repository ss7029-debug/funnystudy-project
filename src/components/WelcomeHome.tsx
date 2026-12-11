import Link from "next/link";
import type { ReactNode } from "react";

import styles from "./WelcomeHome.module.css";

const faces = [
  { outline: "M50 6C76 7 96 27 95 52S75 94 49 94 5 77 5 52 24 7 50 6Z", smile: "M21 57Q47 87 76 54", eyes: [[31, 41], [66, 39]] },
  { outline: "M53 7C77 7 95 25 94 50C94 75 74 94 49 93C23 93 6 75 6 51C6 26 27 7 53 7Z", smile: "M24 57C39 79 59 82 77 54", eyes: [[34, 40], [68, 41]] },
  { outline: "M48 6C75 5 95 22 96 47C98 73 78 93 52 94C26 96 6 79 5 53C4 27 23 8 48 6Z", smile: "M23 57Q48 84 77 56", eyes: [[33, 38], [66, 39]] },
];

function Smiley({ face, className }: { face: (typeof faces)[number]; className: string }) {
  return (
    <svg viewBox="0 0 100 100" className={`${styles.smiley} ${className}`} aria-hidden="true">
      <path d={face.outline} />
      <path d={face.smile} />
      {face.eyes.map(([x, y]) => <circle key={x} cx={x} cy={y} r="4.5" />)}
    </svg>
  );
}

export function FunnyStudyLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className ? `${styles.logo} ${className}` : styles.logo} aria-hidden="true">
      <rect width="64" height="64" rx="18" />
      <text x="32" y="35" textAnchor="middle">FS</text>
      <path d="M15 43Q32 61 49 43" />
    </svg>
  );
}

export function FunnyStudyHeader({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  return (
    <header className={styles.header}>
      {children}
      <div className={styles.brand}>
        <FunnyStudyLogo />
        <span>FunnyStudy</span>
      </div>
      {actions}
    </header>
  );
}

export function WelcomeHome({ children }: { children: ReactNode }) {
  return (
    <div className={styles.page} data-document-page>
      <div className={styles.frame}>
        <div className={styles.illustrations} aria-hidden="true">
          <Smiley face={faces[0]} className={styles.upperLeft} />
          <Smiley face={faces[2]} className={styles.upperInset} />
          <Smiley face={faces[1]} className={styles.upperRight} />
          <Smiley face={faces[2]} className={styles.rightEdge} />
          <Smiley face={faces[1]} className={styles.lowerLeft} />
          <Smiley face={faces[2]} className={styles.bottomLeft} />
          <Smiley face={faces[1]} className={styles.lowerInset} />
          <Smiley face={faces[0]} className={styles.bottomRight} />
          <Smiley face={faces[1]} className={styles.corner} />
        </div>
        <FunnyStudyHeader>{children}</FunnyStudyHeader>
        <main className={styles.hero}>
          <svg viewBox="0 0 120 60" className={styles.accent} aria-hidden="true">
            <path d="M24 49 7 27M60 36V6M96 49l17-22" />
          </svg>
          <h1>Welcome!</h1>
          <Link href="/about" prefetch={false} className={styles.explore}>
            Explore FunnyStudy
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M3 12h17m-7-7 7 7-7 7" />
            </svg>
          </Link>
        </main>
      </div>
    </div>
  );
}
