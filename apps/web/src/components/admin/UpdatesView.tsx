"use client";

// Change 002 (TR-018): /admin/updates — what shipped each month, newest first, for every admin of every branch.
// The notes are code (src/content/updates/YYYY-MM.ts), so every branch shows the same notes after its deploy.
// Opening the page records the newest month as seen for this admin account, which clears the menu dot.
import { useEffect, useState } from "react";
import { useAdminSession } from "@/components/admin/AdminShell";
import { LATEST_UPDATE_MONTH, SHOWN_UPDATES } from "@/content/updates";
import type { MonthlyUpdate } from "@/content/updates/types";
import { isUpdateNew } from "@/lib/updates-seen";

/** Months beyond this many fold under "Earlier updates" to keep the page short on a phone. */
const OPEN_MONTHS = 12;

function monthLabel(month: string): string {
  return new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${month}-01T12:00:00Z`),
  );
}

function Month({ m }: { m: MonthlyUpdate }) {
  return (
    <section className="adm-updates-month" aria-labelledby={`upd-${m.month}`}>
      <h2 id={`upd-${m.month}`}>{monthLabel(m.month)}</h2>
      <ul className="adm-updates-list">
        {m.entries.map((e, i) => (
          <li key={i} className="adm-updates-entry">
            <div className="adm-updates-tags">
              <span className={`adm-updates-tag is-${e.tag.toLowerCase()}`}>{e.tag}</span>
              <span className="adm-updates-area">{e.area}</span>
            </div>
            <h3>{e.title}</h3>
            <p>{e.text}</p>
            {e.where ? <p className="adm-muted adm-updates-where">{e.where}</p> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function UpdatesView() {
  const { user, markUpdatesSeen } = useAdminSession();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!LATEST_UPDATE_MONTH || !isUpdateNew(LATEST_UPDATE_MONTH, user.updatesSeenMonth)) return;
    markUpdatesSeen(LATEST_UPDATE_MONTH).catch(() => setFailed(true));
    // Once per visit: the dot clears through the session, so this does not re-run for the same month.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const recent = SHOWN_UPDATES.slice(0, OPEN_MONTHS);
  const earlier = SHOWN_UPDATES.slice(OPEN_MONTHS);

  return (
    <>
      <h1 className="adm-h1">Updates</h1>
      <p className="adm-lead">
        What changed in the back office and the website, newest first. Every Harold&apos;s branch gets the same
        updates.
      </p>
      {failed ? (
        <div className="adm-error" role="alert">
          Could not mark these updates as read. The dot will clear on your next visit.
        </div>
      ) : null}
      {SHOWN_UPDATES.length === 0 ? <p className="adm-muted">No updates yet.</p> : null}
      {recent.map((m) => (
        <Month key={m.month} m={m} />
      ))}
      {earlier.length > 0 ? (
        <details className="adm-updates-earlier">
          <summary>Earlier updates</summary>
          {earlier.map((m) => (
            <Month key={m.month} m={m} />
          ))}
        </details>
      ) : null}
    </>
  );
}
