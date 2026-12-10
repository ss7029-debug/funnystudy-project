"use client";

import Link from "next/link";
import { useState, type CSSProperties } from "react";
import cardStyles from "./StudyCards.module.css";
import {
  ArrowRightIcon,
  CalendarDaysIcon,
  CheckCircleIcon,
  ChevronDownIcon,
  ClockIcon,
  ExclamationCircleIcon,
  MinusCircleIcon,
  PlayIcon,
} from "@heroicons/react/24/outline";
import { LocalDateTime } from "@/components/LocalDateTime";
import type { PastStudyRowLabel, StudyStatus } from "@/lib/study-participation";

type DashboardStudy = {
  id: number;
  start_datetime_utc: string | null;
  end_datetime_utc: string | null;
  status: StudyStatus;
  pastStudyLabel?: PastStudyRowLabel;
};

const categories = [
  { name: "Completed", icon: CheckCircleIcon, tone: "completed" },
  { name: "Active", icon: PlayIcon, tone: "active" },
  { name: "Missed", icon: ClockIcon, tone: "missed" },
  { name: "Upcoming", icon: CalendarDaysIcon, tone: "upcoming" },
] as const;
const emptyMessages: Record<StudyStatus, string> = {
  Completed: "Your first finish is still ahead. Start with an active study!",
  Active: "Nothing to rate just now. Check back for a fresh dose of humor.",
  Missed: "No past studies to show yet.",
  Upcoming: "Nothing on the horizon yet. More laughs will come along.",
};

// Display copy is independent of the existing status values and category URLs.
const categoryLabels: Record<StudyStatus, string> = {
  Completed: "Completed", Active: "Active", Missed: "Past Studies", Upcoming: "Upcoming",
};

const statusBadges = {
  Completed: { icon: CheckCircleIcon, tone: "completed" },
  Active: { icon: PlayIcon, tone: "active" },
  Upcoming: { icon: CalendarDaysIcon, tone: "upcoming" },
  Missed: { icon: ExclamationCircleIcon, tone: "missed" },
  "Not Applicable": { icon: MinusCircleIcon, tone: "not-applicable" },
  Past: { icon: ClockIcon, tone: "past" },
} as const;

type BadgeStatus = keyof typeof statusBadges;

const statusDescriptions: Record<BadgeStatus, string> = {
  Completed: "You finished this study.",
  Active: "The study is open for participation.",
  Upcoming: "The study has not opened yet.",
  Missed: "You started while the study was available and did not finish.",
  Past: "The study closed with no verified unfinished start.",
  "Not Applicable": "Requires verified evidence that you were ineligible.",
};

const pastStatuses = ["Past", "Missed", "Not Applicable"] as const;

function badgeLabel(status: BadgeStatus) {
  return status === "Past" ? "Past Study" : status;
}

function StudyStatusGuide({ statuses }: { statuses: readonly BadgeStatus[] }) {
  return (
    <aside className={cardStyles.legend} aria-labelledby="study-status-guide" style={{ gridColumn: 1, minWidth: 0 }}>
      <h2 id="study-status-guide">Study Status Guide</h2>
      <p>Understand what each status means for a study.</p>
      <dl>
        {statuses.map((status) => {
          const { icon: Icon, tone } = statusBadges[status];
          return (
            <div key={status} className={`${cardStyles.guideStatus} progress-badge-${tone}`}>
              <dt>
                <Icon aria-hidden="true" width={26} height={26} />
                {badgeLabel(status)}
              </dt>
              <dd>{statusDescriptions[status]}</dd>
            </div>
          );
        })}
      </dl>
    </aside>
  );
}

// Intrinsic icon bounds and basic containment survive even a missing CSS asset.
const iconStyle: CSSProperties = { width: 18, height: 18, minWidth: 18, maxWidth: 18, minHeight: 18, maxHeight: 18, flex: "0 0 18px", display: "block" };
const cardStyle: CSSProperties = {
  display: "block", height: "100%", minWidth: 0, padding: "1.2rem",
  border: "1px solid var(--study-card-border, var(--progress-border, #d3bd94))",
  borderRadius: "1.2rem", backgroundColor: "var(--study-card-background, var(--progress-paper, #fffcf4))",
  color: "var(--progress-ink, #34291e)", overflowWrap: "anywhere",
};

export function selectCategoryStudies(studies: DashboardStudy[], category: StudyStatus, sort = "default", filter = "All statuses") {
  const rows = studies.filter((study) => study.status === category).map((study, index) => ({
    study, number: index + 1,
    label: study.status === "Missed" ? study.pastStudyLabel ?? "Past" : study.status,
  })).filter((row) => filter === "All statuses" || row.label === filter);
  if (sort === "oldest" || sort === "newest") rows.sort((a, b) => {
    const left = a.study.start_datetime_utc ? Date.parse(a.study.start_datetime_utc) : NaN;
    const right = b.study.start_datetime_utc ? Date.parse(b.study.start_datetime_utc) : NaN;
    if (!Number.isFinite(left)) return Number.isFinite(right) ? 1 : a.number - b.number;
    if (!Number.isFinite(right)) return -1;
    return (sort === "oldest" ? left - right : right - left) || a.number - b.number;
  });
  return rows;
}

export function StudyDashboard({ studies, category = null }: { studies: DashboardStudy[]; category?: StudyStatus | null }) {
  const [sort, setSort] = useState("default");
  const [filter, setFilter] = useState("All statuses");
  if (!category) {
    return (
      <section aria-labelledby="my-progress-heading" className="progress-map">
        <p className="progress-eyebrow">Your little corner of the humor study</p>
        <h1 id="my-progress-heading" className="progress-title">My Progress<span aria-hidden="true" className="progress-title-dot">✦</span></h1>
        <nav aria-label="Study categories" className="progress-paths">
          {[categories.slice(0, 2), categories.slice(2)].map((row, index) => (
            <div className="progress-map-row" key={index}>
              <svg className="progress-connector" viewBox="0 0 600 60" preserveAspectRatio="none" aria-hidden="true" focusable="false">
                <path d="M300 0 V16 Q300 28 288 28 H162 Q150 28 150 40 V60 M300 16 Q300 28 312 28 H438 Q450 28 450 40 V60" />
              </svg>
              {row.map(({ name, icon: Icon, tone }) => (
                <Link key={name} href={`/?category=${tone}`} prefetch={false} className={`progress-node progress-node-${tone}`}>
                  <span className="progress-node-top"><Icon aria-hidden="true" /><ArrowRightIcon aria-hidden="true" className="progress-node-arrow" /></span>
                  <span className="progress-node-name">{categoryLabels[name]}</span>
                  <span className="progress-node-count">{studies.filter((study) => study.status === name).length}<span className="progress-node-unit">studies</span></span>
                </Link>
              ))}
            </div>
          ))}
        </nav>
      </section>
    );
  }

  const visibleStudies = studies.filter((study) => study.status === category);
  const rows = selectCategoryStudies(studies, category, sort, filter);
  const heading = category === "Missed" ? categoryLabels.Missed : `${categoryLabels[category]} Studies`;
  const statuses = category === "Missed" ? pastStatuses : [category];
  return (
    <section aria-labelledby="study-category-heading" className="progress-category" style={{
      display: "grid",
      gridTemplateColumns: "minmax(0, 1fr)",
      maxWidth: "49.5rem", marginInline: "auto",
      width: "100%",
    }}>
      <header className="progress-category-header" style={{ gridColumn: 1, minWidth: 0, textAlign: "center" }}>
        <svg className={cardStyles.headingAccent} viewBox="0 0 38 18" width={38} height={18} aria-hidden="true">
          <path d="M6 15 2 10m17 0V2m13 13 4-5" />
        </svg>
        <h1 id="study-category-heading">{heading}</h1>
        <p className="progress-study-total">Total Studies: {visibleStudies.length}</p>
      </header>
      <StudyStatusGuide statuses={statuses} />
      <div className={cardStyles.controls}>
        <p role="status">{rows.length} of {visibleStudies.length} studies</p>
        {filter !== "All statuses" && <button type="button" onClick={() => setFilter("All statuses")}>Clear filter</button>}
        <div className={cardStyles.dropdowns}>
          <span className={cardStyles.selectControl}>
          <span className={cardStyles.selectMeasure} aria-hidden="true">{sort === "newest" ? "Newest" : sort === "oldest" ? "Oldest" : sort === "number" ? "Study number" : "Sort by"}</span>
          <select aria-label="Sort studies" value={sort} onChange={(event) => setSort(event.target.value)}>
            <option value="default">Sort by</option><option value="newest">Newest</option>
            <option value="oldest">Oldest</option><option value="number">Study number</option>
          </select>
          <ChevronDownIcon aria-hidden="true" width={16} height={16} className={cardStyles.selectChevron} />
          </span>
          <span className={cardStyles.selectControl}>
          <span className={cardStyles.selectMeasure} aria-hidden="true">{filter === "Past" ? badgeLabel("Past") : filter}</span>
          <select aria-label="Filter by status" value={filter} onChange={(event) => setFilter(event.target.value)}>
            <option>All statuses</option>
            {statuses.map((status) => <option key={status} value={status}>{badgeLabel(status)}</option>)}
          </select>
          <ChevronDownIcon aria-hidden="true" width={16} height={16} className={cardStyles.selectChevron} />
          </span>
        </div>
      </div>
      {rows.length === 0 ? (
        <p className="progress-empty" style={{ gridColumn: 1, minWidth: 0 }}>{visibleStudies.length ? "No studies match this status. Try another status or clear the filter above." : emptyMessages[category]}</p>
      ) : (
        <ul className={`progress-study-list ${cardStyles.cards}`} aria-label={heading} style={{ gridColumn: 1, minWidth: 0 }}>
          {rows.map(({ study, number, label }) => {
            const canOpen = study.status === "Active" || study.status === "Completed";
            const { icon: StatusIcon, tone } = statusBadges[label];
            const content = (
              <>
                <div className="progress-card-heading" style={{ display: "flex", flexWrap: "nowrap", alignItems: "center", justifyContent: "space-between", gap: ".65rem", marginBottom: ".75rem", paddingBottom: ".75rem", borderBottom: "1px solid var(--study-card-border)" }}>
                  <h2 style={{ display: "inline-flex", alignItems: "center", gap: ".5rem", fontSize: "1.1rem", fontWeight: 700 }}>Study {number}{canOpen ? <ArrowRightIcon aria-hidden="true" className="progress-card-arrow" width={18} height={18} style={iconStyle} /> : null}</h2>
                  <span className={`progress-badge progress-badge-${tone}`} style={{ display: "inline-flex", alignItems: "center", gap: ".4rem", maxWidth: "100%", flexShrink: 0, padding: ".35rem .65rem", borderRadius: ".65rem", fontSize: ".85rem", fontWeight: 650, lineHeight: 1.4 }}>
                    <StatusIcon aria-hidden="true" width={18} height={18} style={iconStyle} />
                    <span className="progress-card-status">{badgeLabel(label)}</span>
                  </span>
                </div>
                <div className="progress-card-dates" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 18px minmax(0, 1fr)", gap: ".5rem", lineHeight: 1.5 }}>
                  <dl>
                    <dt>Available From</dt>
                    <dd>{study.start_datetime_utc ? <LocalDateTime value={study.start_datetime_utc} format="date" /> : "No start date"}</dd>
                  </dl>
                  <ArrowRightIcon aria-hidden="true" width={18} height={18} style={{ ...iconStyle, alignSelf: "start", justifySelf: "center", marginTop: "1.65rem", opacity: .65 }} />
                  <dl style={{ textAlign: "right" }}>
                    <dt>Available Until</dt>
                    <dd>{study.end_datetime_utc ? <LocalDateTime value={study.end_datetime_utc} format="date" /> : "No end date"}</dd>
                  </dl>
                </div>
              </>
            );
            return (
              <li key={study.id} style={{ minWidth: 0 }}>
                {canOpen ? (
                  <Link href={`/study/${study.id}`} prefetch={false} className="progress-study-card progress-study-card-link" style={cardStyle} aria-label={`${study.status === "Completed" ? "View results for" : "Open"} study ${number}`}>{content}</Link>
                ) : <div className="progress-study-card" style={cardStyle}>{content}</div>}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
