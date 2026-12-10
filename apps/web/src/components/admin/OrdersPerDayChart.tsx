"use client";

// Change 004 (TR-020): Reports → "Last 7 days" — paid orders on each of the last seven store days.
// Drawn as HTML bars (no chart library): text, focus and the phone layout come from CSS. The data is
// the existing sales report for the 7-day range, so the bars use the same "paid" rule and store-day
// boundaries as the Orders tile.
import { useEffect, useRef, useState } from "react";
import { formatCents } from "@harolds/pricing";
import { adminApi } from "@/components/admin/admin-api";
import { storeLastNDays } from "@/lib/admin-format";

type Day = { date: string; orderCount: number; grossSalesCents: number };

/** A calendar date (YYYY-MM-DD) formatted on its own, independent of any timezone. */
function formatDay(date: string, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat("en-US", { ...options, timeZone: "UTC" }).format(new Date(`${date}T12:00:00Z`));
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

export function OrdersPerDayChart({ timezone }: { timezone: string }) {
  const [days, setDays] = useState<Day[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const range = storeLastNDays(timezone, 7);
    const controller = new AbortController();
    setDays(null);
    setFailed(false);
    adminApi<{ days: Day[] }>(`/api/internal/admin/reports?from=${range.from}&to=${range.to}`, {
      signal: controller.signal,
    })
      .then((report) => {
        const byDate = new Map(report.days.map((d) => [d.date, d]));
        setDays(range.dates.map((date) => byDate.get(date) ?? { date, orderCount: 0, grossSalesCents: 0 }));
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) {
          console.warn("orders-per-day chart failed", err);
          setFailed(true);
        }
      });
    return () => controller.abort();
  }, [timezone]);

  // Tapping anywhere outside the graph closes the day panel (phones have no hover-out).
  useEffect(() => {
    if (selected === null) return;
    const onDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setSelected(null);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [selected]);

  if (failed) return <p className="adm-muted">Could not load the last 7 days.</p>;
  if (!days) return <div className="adm-chart adm-chart-loading" aria-busy="true" aria-label="Loading the last 7 days" />;

  const max = Math.max(0, ...days.map((d) => d.orderCount));
  const total = days.reduce((sum, d) => sum + d.orderCount, 0);
  const busiest = days.reduce<Day | null>((best, d) => (d.orderCount > (best?.orderCount ?? 0) ? d : best), null);
  const lastIndex = days.length - 1;

  return (
    <div className="adm-chart" ref={rootRef}>
      <ol className="adm-chart-bars" role="list" aria-label="Paid orders per day, last 7 days">
        {days.map((d, i) => {
          // The tallest bar sets the scale; a day above 0 is always at least a visible sliver.
          const pct = max === 0 ? 0 : Math.max(4, Math.round((d.orderCount / max) * 100));
          const isToday = i === lastIndex;
          const long = formatDay(d.date, { weekday: "short", month: "short", day: "numeric" });
          const detail = `${long} · ${plural(d.orderCount, "order", "orders")} · ${formatCents(d.grossSalesCents)} sales`;
          return (
            <li key={d.date} className="adm-chart-col">
              <button
                type="button"
                className={[
                  "adm-chart-hit",
                  isToday ? "is-today" : "",
                  selected === i ? "is-selected" : "",
                ].join(" ")}
                aria-label={detail}
                aria-pressed={selected === i}
                // A tap fires mouseenter then click, so click only selects (a toggle would close
                // the panel the tap just opened). Tapping outside or another bar moves or closes it.
                onClick={() => setSelected(i)}
                onMouseEnter={() => setSelected(i)}
                onMouseLeave={() => setSelected((s) => (s === i ? null : s))}
                onFocus={() => setSelected(i)}
                onBlur={() => setSelected((s) => (s === i ? null : s))}
              >
                <span className="adm-chart-count" aria-hidden="true">{d.orderCount}</span>
                <span className="adm-chart-track" aria-hidden="true">
                  <span className={d.orderCount === 0 ? "adm-chart-bar is-zero" : "adm-chart-bar"} style={{ height: `${pct}%` }} />
                </span>
                <span className="adm-chart-label" aria-hidden="true">
                  {isToday ? (
                    "Today"
                  ) : (
                    <>
                      <span className="adm-chart-wd">{formatDay(d.date, { weekday: "short" })}</span>{" "}
                      <span className="adm-chart-dd">{formatDay(d.date, { day: "numeric" })}</span>
                    </>
                  )}
                </span>
              </button>
              {selected === i ? (
                <div className="adm-chart-panel" role="status">
                  {detail}
                </div>
              ) : null}
            </li>
          );
        })}
      </ol>
      <p className="adm-chart-summary">
        {total === 0
          ? "No paid orders in the last 7 days."
          : `${plural(total, "order", "orders")} in the last 7 days · busiest: ${formatDay(busiest!.date, {
              weekday: "short",
              month: "short",
              day: "numeric",
            })} (${busiest!.orderCount})`}
      </p>
      {/* A <table> ignores width: 1px, so the visually hidden box is a wrapping div. */}
      <div className="sr-only">
      <table>
        <caption>Paid orders per day, last 7 days</caption>
        <thead>
          <tr>
            <th scope="col">Day</th>
            <th scope="col">Orders</th>
            <th scope="col">Sales</th>
          </tr>
        </thead>
        <tbody>
          {days.map((d) => (
            <tr key={d.date}>
              <td>{formatDay(d.date, { weekday: "long", month: "long", day: "numeric" })}</td>
              <td>{d.orderCount}</td>
              <td>{formatCents(d.grossSalesCents)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </div>
  );
}
