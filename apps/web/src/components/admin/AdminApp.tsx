"use client";

// SPRINT-8 / SPRINT-18.3 / SPRINT-19: admin application shell and screens — role nav, dense tables, confirmation.
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { formatCents } from "@harolds/pricing";
import { adminApi } from "@/components/admin/admin-api";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";
import { AdminForm, SaveBar } from "@/components/admin/SaveBar";
import { useAdminSession } from "@/components/admin/AdminShell";
import {
  AdminDashboardSkeleton,
  AdminFormSkeleton,
  AdminTableSkeleton,
  AdminViewSkeleton,
} from "@/components/admin/AdminSkeletons";
import { formatStoreDateTime, storeTodayIso, US_TIMEZONES } from "@/lib/admin-format";
import { SeoView } from "@/components/admin/SeoView";
import { OrdersPerDayChart } from "@/components/admin/OrdersPerDayChart";
import { UpdatesView } from "@/components/admin/UpdatesView";
import {
  ORDER_STATUS_FILTERS,
  ordersQueryToSearch,
  parseOrdersQuery,
  type OrdersQuery,
} from "@/lib/admin-orders-query";

type Flash = { kind: "ok" | "err"; text: string } | null;

/** SPRINT-19: a payment attempt's method as an operator reads it. Older rows are cards. */
function paymentMethodLabel(value: unknown): string {
  if (value === "apple_pay") return "Apple Pay";
  if (value === "google_pay") return "Google Pay";
  return "Card";
}

function money(cents: number): string {
  return formatCents(Math.max(0, cents));
}

export function AdminApp() {
  // SPRINT-17: the shell — session, sidebar, <main> — moved to AdminShell, mounted by the
  // (admin) route-group layout. A route change inside the group no longer unmounts the sidebar.
  // This component is now only the section switch that fills <main>.
  const pathname = usePathname();
  const { user, timezone } = useAdminSession();

  const parts = pathname.split("/").filter(Boolean);
  const section = parts[1] ?? "";
  const id = parts[2];

  return (
    <>
      {section === "" && <DashboardView timezone={timezone} />}
      {section === "categories" && !id && <CategoriesView />}
      {section === "categories" && id && <CategoryView id={id} />}
      {section === "menu" && !id && <MenuView />}
      {section === "menu" && id === "curation" && <CurationView />}
      {section === "menu" && id === "new" && <NewItemView />}
      {section === "menu" && id && id !== "curation" && id !== "new" && <ItemView id={id} />}
      {section === "modifiers" && !id && <ModifiersView />}
      {section === "modifiers" && id && <GroupView id={id} />}
      {section === "store" && <StoreView role={user.role} />}
      {section === "orders" && !id && (
        <Suspense fallback={<AdminTableSkeleton rows={10} cols={8} />}>
          <OrdersView timezone={timezone} />
        </Suspense>
      )}
      {section === "orders" && id && <OrderDetail id={id} timezone={timezone} embedded={false} />}
      {section === "reports" && <ReportsView key={timezone} timezone={timezone} />}
      {section === "jobs" && <JobsView />}
      {section === "updates" && <UpdatesView />}
      {section === "staff" && user.role === "OWNER" && <StaffView />}
      {/* SPRINT-18: a lower role is told why, rather than shown a blank screen. The API refuses it too. */}
      {section === "seo" && (user.role === "OWNER" ? <SeoView /> : <OwnerOnlyNotice section="SEO" />)}
    </>
  );
}

/**
 * Design v1.1 badges. Colour never carries the meaning on its own — the status word is always
 * printed — so the four tones only reinforce what the text already says.
 */
/** SPRINT-18: what a manager sees on an owner-only section. */
function OwnerOnlyNotice({ section }: { section: string }) {
  return (
    <>
      <h1 className="adm-h1">{section}</h1>
      <div className="adm-error" role="alert" data-testid="owner-only-notice">
        Owner only. {section} settings change what search engines publish about the business, so only the owner can
        view or edit them.
      </div>
    </>
  );
}

function StatusBadge({ status }: { status: string }) {
  const variant =
    status === "READY" || status === "PAID"
      ? "badge-open"
      : status === "REFUNDED" || status === "CANCELLED"
        ? "badge-danger"
        : status === "PICKED_UP" || status === "COMPLETED"
          ? "badge-neutral"
          : "badge-warn";
  return <span className={`badge ${variant}`}>{status.replace(/_/g, " ").toLowerCase()}</span>;
}

function useFlash(): [Flash, (f: Flash) => void] {
  const [flash, setFlash] = useState<Flash>(null);
  return [flash, setFlash];
}

function FlashBar({ flash }: { flash: Flash }) {
  if (!flash) return null;
  return <div className={flash.kind === "ok" ? "adm-ok" : "adm-error"}>{flash.text}</div>;
}

function DashboardView({ timezone }: { timezone: string }) {
  const [data, setData] = useState<Record<string, unknown> | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(() => {
    adminApi<Record<string, unknown>>("/api/internal/admin/dashboard")
      .then(setData)
      .catch((e: unknown) => setErr(e instanceof Error ? e.message : "Failed"));
  }, []);
  useEffect(() => {
    load();
    const t = setInterval(load, 15_000);
    return () => clearInterval(t);
  }, [load]);
  if (err) return <div className="adm-error">{err}</div>;
  if (!data) return <AdminDashboardSkeleton />;
  const jobs = data.jobs as { deadCount: number; counts: Record<string, number>; oldestPendingAgeMs: number | null };
  const print = data.print as {
    counts: Record<string, number>;
    oldestQueuedAgeMs: number | null;
    printers: Array<{ serial: string; lastPolledAt: string | null; stale: boolean; ageMs: number | null }>;
  };
  const today = data.today as { countsByStatus: Record<string, number>; unacknowledgedPastThreshold: number; liveQueueCount: number };
  const store = data.store as { isOpen: boolean; acceptingOrders: boolean; prepMinutes: number; isBusy: boolean };
  const reconciliation = (data.reconciliation ?? {
    lastRunAt: null,
    lastFindingCount: null,
    overdue: true,
  }) as {
    lastRunAt: string | null;
    lastBusinessDate: string | null;
    lastFindingCount: number | null;
    overdue: boolean;
  };
  return (
    <>
      <h1 className="adm-h1">Operations</h1>
      <p className="adm-lead">Printer, jobs, today&apos;s orders, store state. Times in {timezone}.</p>
      <div className="adm-cards">
        <div className={jobs.deadCount > 0 ? "adm-card adm-dead" : "adm-card"}>
          <h2>Dead jobs</h2>
          <div className="adm-stat">{jobs.deadCount}</div>
          <p className="adm-muted">{jobs.deadCount > 0 ? "A customer or manager was not told. Open Jobs." : "None."}</p>
        </div>
        <div className="adm-card">
          <h2>Store</h2>
          <p>{store.isOpen ? "Open" : "Closed"} · {store.acceptingOrders ? "Accepting orders" : "Not accepting"}</p>
          <p>Prep {store.prepMinutes} min {store.isBusy ? "(busy)" : ""}</p>
        </div>
        <div className="adm-card">
          <h2>Live kitchen queue</h2>
          <div className="adm-stat">{today.liveQueueCount}</div>
          <p>Unacked past threshold: {today.unacknowledgedPastThreshold}</p>
        </div>
        <div className="adm-card">
          <h2>Print jobs</h2>
          <p>Queued {print.counts.QUEUED ?? 0} · Failed {print.counts.FAILED ?? 0}</p>
          <p>Oldest queued: {print.oldestQueuedAgeMs == null ? "—" : `${Math.round(print.oldestQueuedAgeMs / 1000)}s`}</p>
        </div>
        <div className={reconciliation.overdue || (reconciliation.lastFindingCount ?? 0) > 0 ? "adm-card adm-dead" : "adm-card"}>
          <h2>Reconciliation</h2>
          <p>
            {reconciliation.lastRunAt
              ? `Last run ${formatStoreDateTime(reconciliation.lastRunAt, timezone)} · ${reconciliation.lastFindingCount ?? 0} finding(s)`
              : "Has not run yet."}
          </p>
          <p className="adm-muted">
            {reconciliation.overdue
              ? "No pass in more than 26 hours — that is a problem."
              : reconciliation.lastFindingCount
                ? "A discrepancy is recorded. Open Jobs if an alert was raised."
                : "A run that finds nothing is information."}
          </p>
        </div>
      </div>
      <div className="adm-card" style={{ marginBottom: "0.75rem" }}>
        <h2>Printers</h2>
        {print.printers.map((p) => (
          <p key={p.serial}>
            <span className={p.stale ? "adm-badge adm-badge-hot" : "adm-badge adm-badge-ok"}>{p.stale ? "stale" : "polling"}</span>{" "}
            {p.serial} · last poll {p.lastPolledAt ? formatStoreDateTime(p.lastPolledAt, timezone) : "never"}
          </p>
        ))}
      </div>
      <div className="adm-card">
        <h2>Today by status</h2>
        <p>{Object.entries(today.countsByStatus).filter(([, n]) => n > 0).map(([s, n]) => `${s} ${n}`).join(" · ") || "No orders yet today."}</p>
      </div>
    </>
  );
}

type AdminCategory = {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  imageUrl?: string | null;
  isActive?: boolean;
  sortOrder?: number;
  updatedAt?: string;
};

/** How close to a scroll edge the pointer must be before the list starts moving. */
const DRAG_SCROLL_EDGE_PX = 72;
/** Fastest step, when the pointer is at or past the edge. */
const DRAG_SCROLL_MAX_PX = 24;

/**
 * HTML5 drag calls preventDefault on dragover so a drop is legal, and that also
 * kills the browser's own auto-scroll. Walk the table's overflow ancestors (and
 * the window) and scroll any that the pointer is pressing against.
 */
function autoScrollDuringDrag(from: HTMLElement | null, y: number) {
  const scrollers: Array<{ top: number; bottom: number; by: (dy: number) => void }> = [];
  let el: HTMLElement | null = from;
  while (el) {
    const { overflowY } = getComputedStyle(el);
    if ((overflowY === "auto" || overflowY === "scroll") && el.scrollHeight > el.clientHeight + 1) {
      const node = el;
      const r = node.getBoundingClientRect();
      scrollers.push({ top: r.top, bottom: r.bottom, by: (dy) => { node.scrollTop += dy; } });
    }
    el = el.parentElement;
  }
  const root = document.scrollingElement ?? document.documentElement;
  if (root.scrollHeight > root.clientHeight + 1) {
    scrollers.push({
      top: 0,
      bottom: window.innerHeight,
      by: (dy) => {
        // scrollBy is unreliable during an HTML5 drag in Chromium; mutating
        // the scrolling element's scrollTop is what actually moves the page.
        const before = root.scrollTop;
        root.scrollTop += dy;
        if (root.scrollTop === before) window.scrollBy(0, dy);
      },
    });
  }
  for (const s of scrollers) {
    let dy = 0;
    if (y < s.top + DRAG_SCROLL_EDGE_PX) {
      const t = Math.min(1, Math.max(0, (s.top + DRAG_SCROLL_EDGE_PX - y) / DRAG_SCROLL_EDGE_PX));
      dy = -Math.ceil(DRAG_SCROLL_MAX_PX * t);
    } else if (y > s.bottom - DRAG_SCROLL_EDGE_PX) {
      const t = Math.min(1, Math.max(0, (y - (s.bottom - DRAG_SCROLL_EDGE_PX)) / DRAG_SCROLL_EDGE_PX));
      dy = Math.ceil(DRAG_SCROLL_MAX_PX * t);
    }
    if (dy) s.by(dy);
  }
}

/**
 * Categories, on their own screen.
 *
 * They used to sit in a collapsed accordion above the item filters, which meant the Menu screen
 * carried two unrelated tables and a create form. A category is its own thing — it has a name, a
 * storefront rail image, an order and an active flag — so it gets its own screen and the Menu
 * screen is left to do one job.
 */
function CategoriesView() {
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [reordering, setReordering] = useState(false);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  const [flash, setFlash] = useFlash();
  const categoriesRef = useRef(categories);
  categoriesRef.current = categories;
  const dragSnapshot = useRef<AdminCategory[] | null>(null);
  const didDrop = useRef(false);
  const tableWrapRef = useRef<HTMLDivElement | null>(null);
  const overIdRef = useRef(overId);
  overIdRef.current = overId;

  const load = useCallback(() => {
    adminApi<AdminCategory[]>("/api/internal/admin/menu/categories")
      .then(setCategories)
      .catch((e: unknown) => setFlash({ kind: "err", text: e instanceof Error ? e.message : "Failed" }))
      .finally(() => setLoaded(true));
  }, [setFlash]);
  useEffect(load, [load]);

  // While a row is held, keep scrolling the panel (or the window) if the pointer
  // sits in the top or bottom edge. dragover only fires on move, so a rAF loop
  // uses the last known Y and keeps going when the pointer is held still.
  useEffect(() => {
    if (!draggingId) return;
    let pointer: { x: number; y: number } | null = null;
    let raf = 0;

    function onDragOver(e: globalThis.DragEvent) {
      pointer = { x: e.clientX, y: e.clientY };
    }

    function step() {
      if (pointer) {
        autoScrollDuringDrag(tableWrapRef.current, pointer.y);
        const hit = document.elementFromPoint(pointer.x, pointer.y);
        const id = hit?.closest("[data-category-id]")?.getAttribute("data-category-id");
        if (id && id !== overIdRef.current) setOverId(id);
      }
      raf = requestAnimationFrame(step);
    }

    document.addEventListener("dragover", onDragOver);
    raf = requestAnimationFrame(step);
    return () => {
      document.removeEventListener("dragover", onDragOver);
      cancelAnimationFrame(raf);
    };
  }, [draggingId]);

  /**
   * The storefront's category rail tile. Uploaded through the same content-addressed pipeline as
   * a menu item's photograph, so there is one set of size and format limits, not two. Removing
   * detaches the image; the bytes go when the retention sweeper runs.
   */
  async function setCategoryImage(categoryId: string, file: File | null) {
    try {
      if (file) {
        const body = new FormData();
        body.append("file", file);
        await adminApi(`/api/internal/admin/menu/categories/${categoryId}/image`, { method: "POST", body });
        setFlash({ kind: "ok", text: "Category image set. The storefront rail shows it now." });
      } else {
        await adminApi(`/api/internal/admin/menu/categories/${categoryId}/image`, { method: "DELETE" });
        setFlash({
          kind: "ok",
          text: "Category image removed. The rail falls back to the category's initial.",
        });
      }
      load();
    } catch (e) {
      setFlash({ kind: "err", text: e instanceof Error ? e.message : "Not saved." });
    }
  }

  /**
   * This table's row order is the /menu tab and section order. A drop (or an arrow key on the
   * handle) writes the full sequence through the atomic reorder endpoint so /menu never sees a
   * half-applied shuffle. The handle locks while the write is in flight.
   */
  async function persistOrder(next: AdminCategory[], previous: AdminCategory[]) {
    if (next.length === 0) return;
    if (next.every((c, i) => c.id === previous[i]?.id)) return;
    setCategories(next);
    setReordering(true);
    try {
      await adminApi("/api/internal/admin/menu/reorder", {
        method: "POST",
        body: JSON.stringify({ kind: "categories", orderedIds: next.map((c) => c.id) }),
      });
      setFlash({ kind: "ok", text: "Menu order saved. /menu shows this sequence now." });
    } catch (e) {
      setCategories(previous);
      setFlash({ kind: "err", text: e instanceof Error ? e.message : "Order not saved." });
    } finally {
      setReordering(false);
    }
  }

  function moveAt(list: AdminCategory[], from: number, to: number): AdminCategory[] {
    if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list;
    const next = [...list];
    const [row] = next.splice(from, 1);
    if (!row) return list;
    next.splice(to, 0, row);
    return next;
  }

  async function moveCategory(index: number, direction: -1 | 1) {
    const next = moveAt(categories, index, index + direction);
    await persistOrder(next, categories);
  }

  function onHandleDragStart(e: DragEvent<HTMLButtonElement>, id: string) {
    if (reordering) {
      e.preventDefault();
      return;
    }
    didDrop.current = false;
    dragSnapshot.current = categories;
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", id);
    e.dataTransfer.setData("application/x-harolds-category", id);
    setDraggingId(id);
  }

  function onRowDragOver(e: DragEvent<HTMLTableRowElement>, id: string) {
    if (!draggingId) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (overId !== id) setOverId(id);
  }

  async function onRowDrop(e: DragEvent<HTMLTableRowElement>, targetId: string) {
    if (!draggingId) return;
    e.preventDefault();
    didDrop.current = true;
    const previous = dragSnapshot.current ?? categoriesRef.current;
    const next = moveAt(
      previous,
      previous.findIndex((c) => c.id === draggingId),
      previous.findIndex((c) => c.id === targetId),
    );
    setOverId(null);
    setDraggingId(null);
    dragSnapshot.current = null;
    await persistOrder(next, previous);
  }

  function onHandleDragEnd() {
    if (!didDrop.current && dragSnapshot.current) {
      setCategories(dragSnapshot.current);
    }
    dragSnapshot.current = null;
    setDraggingId(null);
    setOverId(null);
  }

  if (!loaded) return <AdminTableSkeleton rows={6} cols={6} />;

  return (
    <>
      <div className="adm-top">
        <h2>Categories</h2>
        <div className="right">
          <Link className="adm-btn adm-btn-ghost" href="/admin/menu">Menu items</Link>
        </div>
      </div>
      <p className="adm-lead">
        The sections the storefront groups items into. Open a category to rename it. This
        table&apos;s order is the /menu tab and section order &mdash; drag a row by the handle
        to move it. A category with no rail image falls back to its first initial, which is the
        design&apos;s placeholder.
      </p>
      <FlashBar flash={flash} />

      <AdminForm
        title="New category"
        description="Slug is derived from the name unless you set one. It appears in the storefront URL. A new category lands at the end of the menu."
        label="Create category"
        onSubmit={async (formEl) => {
          const form = new FormData(formEl);
          try {
            await adminApi("/api/internal/admin/menu/categories", {
              method: "POST",
              body: JSON.stringify({ name: form.get("name"), slug: form.get("slug") || undefined }),
            });
            setFlash({ kind: "ok", text: "Category created." });
            formEl.reset();
            load();
          } catch (err) {
            setFlash({ kind: "err", text: err instanceof Error ? err.message : "Not saved." });
          }
        }}
      >
        <label className="adm-field">Name<input name="name" required placeholder="Wings" /></label>
        <label className="adm-field">Slug (optional)<input name="slug" placeholder="wings" /></label>
      </AdminForm>

      <h2>All categories</h2>
      <div className="adm-table-wrap" ref={tableWrapRef}>
        <table className="adm-table">
          <thead>
            <tr><th>Order</th><th>Name</th><th>Slug</th><th>Rail image</th><th>Active</th><th></th></tr>
          </thead>
          <tbody>
            {categories.map((c, index) => {
              const dragIndex = draggingId ? categories.findIndex((row) => row.id === draggingId) : -1;
              const dropClass =
                draggingId && overId === c.id && draggingId !== c.id
                  ? dragIndex >= 0 && index > dragIndex
                    ? "adm-drop-below"
                    : "adm-drop-above"
                  : undefined;
              return (
              <tr
                key={c.id}
                data-category-id={c.id}
                className={[draggingId === c.id ? "adm-dragging" : null, dropClass].filter(Boolean).join(" ") || undefined}
                onDragOver={(e) => onRowDragOver(e, c.id)}
                onDrop={(e) => void onRowDrop(e, c.id)}
              >
                <td>
                  <div className="adm-order">
                    <button
                      type="button"
                      className="adm-drag"
                      draggable={!reordering}
                      disabled={reordering}
                      aria-label={`Drag to reorder ${c.name}. Arrow keys also move it.`}
                      onDragStart={(e) => onHandleDragStart(e, c.id)}
                      onDragEnd={onHandleDragEnd}
                      onKeyDown={(e) => {
                        if (e.key === "ArrowUp") {
                          e.preventDefault();
                          void moveCategory(index, -1);
                        } else if (e.key === "ArrowDown") {
                          e.preventDefault();
                          void moveCategory(index, 1);
                        }
                      }}
                    >
                      <span className="adm-drag-grip" aria-hidden="true" />
                    </button>
                    <span className="adm-order-n">{index + 1}</span>
                  </div>
                </td>
                <td style={{ fontWeight: 600 }}>
                  <Link className="adm-link" href={`/admin/categories/${c.id}`}>{c.name}</Link>
                </td>
                <td className="adm-muted">{c.slug}</td>
                <td>
                  <div className="adm-imgcell">
                    {c.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element -- admin preview of local media
                      <img src={c.imageUrl} alt="" className="adm-thumb" />
                    ) : (
                      <span className="adm-thumb adm-thumb-empty" aria-hidden="true">
                        {c.name.trim().charAt(0)}
                      </span>
                    )}
                    <label className="adm-btn adm-btn-ghost">
                      {c.imageUrl ? "Replace" : "Upload"}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="sr-only"
                        onChange={(e) => {
                          const f = e.target.files?.[0] ?? null;
                          e.target.value = "";
                          if (f) void setCategoryImage(c.id, f);
                        }}
                      />
                    </label>
                    {c.imageUrl ? (
                      <button
                        type="button"
                        className="adm-btn adm-btn-ghost"
                        onClick={() => void setCategoryImage(c.id, null)}
                      >
                        Remove
                      </button>
                    ) : null}
                  </div>
                </td>
                <td>
                  {c.isActive === false ? (
                    <span className="adm-badge">inactive</span>
                  ) : (
                    <span className="adm-badge adm-badge-ok">active</span>
                  )}
                </td>
                <td>
                  <div className="adm-imgcell">
                  <Link className="adm-btn adm-btn-ghost" href={`/admin/categories/${c.id}`}>
                    Edit
                  </Link>
                  <button
                    type="button"
                    className="adm-btn adm-btn-ghost"
                    onClick={async () => {
                      try {
                        await adminApi(`/api/internal/admin/menu/categories/${c.id}`, {
                          method: "PATCH",
                          body: JSON.stringify({ isActive: c.isActive === false, confirmDeactivate: true }),
                        });
                        setFlash({
                          kind: "ok",
                          text:
                            c.isActive === false
                              ? "Category reactivated."
                              : "Category deactivated. Active items in it are hidden from the storefront.",
                        });
                        load();
                      } catch (err) {
                        setFlash({ kind: "err", text: err instanceof Error ? err.message : "Not saved." });
                      }
                    }}
                  >
                    {c.isActive === false ? "Reactivate" : "Deactivate"}
                  </button>
                  </div>
                </td>
              </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}

/**
 * One category. Name, slug, and the optional description that sits under the /menu heading.
 * Image, order, and active stay on the list — those are one-tap actions, not a form.
 */
function CategoryView({ id }: { id: string }) {
  const [category, setCategory] = useState<AdminCategory | null>(null);
  const [flash, setFlash] = useFlash();
  const load = useCallback(() => {
    adminApi<AdminCategory>(`/api/internal/admin/menu/categories/${id}`)
      .then(setCategory)
      .catch((e: unknown) => setFlash({ kind: "err", text: e instanceof Error ? e.message : "Failed" }));
  }, [id, setFlash]);
  useEffect(load, [load]);

  if (!category) return <AdminFormSkeleton fields={3} />;

  return (
    <>
      <div className="adm-top">
        <h1 className="adm-h1">{category.name}</h1>
        <div className="right">
          <Link className="adm-btn adm-btn-ghost" href="/admin/categories">Back to categories</Link>
        </div>
      </div>
      <p className="adm-lead">
        The name is what /menu tabs and section headings show. The slug is the category&apos;s
        URL key &mdash; leave it unless you intend to change those links. Items stay in this
        category when you rename it.
      </p>
      <FlashBar flash={flash} />
      <AdminForm
        key={`${category.id}-${category.updatedAt ?? category.slug}`}
        title="Category details"
        description="Renaming does not move or hide items. They keep this category under the new name."
        label="Save category"
        onSubmit={async (formEl) => {
          const form = new FormData(formEl);
          try {
            await adminApi(`/api/internal/admin/menu/categories/${id}`, {
              method: "PATCH",
              body: JSON.stringify({
                name: form.get("name"),
                slug: form.get("slug"),
                description: form.get("description") || null,
              }),
            });
            setFlash({ kind: "ok", text: "Category saved. /menu shows the new name now." });
            load();
          } catch (err) {
            setFlash({ kind: "err", text: err instanceof Error ? err.message : "Not saved." });
          }
        }}
      >
        <label className="adm-field">
          Name
          <input name="name" required defaultValue={category.name} />
        </label>
        <label className="adm-field">
          Slug
          <input name="slug" required defaultValue={category.slug} />
        </label>
        <label className="adm-field adm-form-wide">
          Description
          <textarea
            name="description"
            defaultValue={category.description ?? ""}
            placeholder="Optional. Shown under the section heading on /menu."
          />
        </label>
      </AdminForm>
    </>
  );
}

function MenuView() {
  const [items, setItems] = useState<Array<Record<string, unknown>>>([]);
  const [loaded, setLoaded] = useState(false);
  const [categories, setCategories] = useState<
    Array<{ id: string; name: string; slug: string; imageUrl?: string | null }>
  >([]);
  const [filters, setFilters] = useState({ categoryId: "", isSoldOut: "", isUnverifiedPrice: "", q: "" });
  const [flash, setFlash] = useFlash();
  // The storefront's "Most ordered" band, in display order.
  //
  // Held SEPARATELY from `items` and loaded from the curation endpoint, not from the table rows.
  // The table is filtered — by category, by sold-out, by search — but PUT /menu/curation replaces
  // the whole list, so writing only what is on screen would silently drop every curated item the
  // current filter hides.
  const [mostOrderedIds, setMostOrderedIds] = useState<string[]>([]);
  const [curationBusy, setCurationBusy] = useState<string | null>(null);
  const load = useCallback(() => {
    const q = new URLSearchParams();
    if (filters.categoryId) q.set("categoryId", filters.categoryId);
    if (filters.isSoldOut) q.set("isSoldOut", filters.isSoldOut);
    if (filters.isUnverifiedPrice) q.set("isUnverifiedPrice", filters.isUnverifiedPrice);
    if (filters.q) q.set("q", filters.q);
    adminApi<Array<Record<string, unknown>>>(`/api/internal/admin/menu/items?${q}`)
      .then(setItems)
      .catch((e: unknown) => setFlash({ kind: "err", text: e instanceof Error ? e.message : "Failed" }))
      .finally(() => setLoaded(true));
  }, [filters, setFlash]);
  useEffect(() => {
    adminApi<Array<{ id: string; name: string; slug: string; imageUrl?: string | null }>>(
      "/api/internal/admin/menu/categories",
    )
      .then(setCategories)
      .catch(() => undefined);
    adminApi<{ mostOrdered: Array<{ id: string }> }>("/api/internal/admin/menu/curation")
      .then((d) => setMostOrderedIds(d.mostOrdered.map((i) => i.id)))
      .catch(() => undefined);
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  /**
   * Add or remove one item from the storefront's "Most ordered" band.
   *
   * Adding APPENDS, so the existing display order is never reshuffled by an unrelated edit, and
   * the new item lands at the end of the band. Removing filters in place. The server rewrites
   * `mostOrderedSortOrder` from the array's order and records an audit entry.
   *
   * The optimistic update is reverted if the write fails — a toggle that flips back is how the
   * operator learns the storefront did not change.
   */
  async function toggleMostOrdered(itemId: string, next: boolean) {
    const previous = mostOrderedIds;
    const updated = next ? [...previous, itemId] : previous.filter((id) => id !== itemId);
    setMostOrderedIds(updated);
    setCurationBusy(itemId);
    try {
      await adminApi("/api/internal/admin/menu/curation", {
        method: "PUT",
        body: JSON.stringify({ kind: "mostOrdered", itemIds: updated }),
      });
      setFlash({
        kind: "ok",
        text: next
          ? `Added to Most ordered. The section shows ${updated.length} item(s).`
          : updated.length === 0
            ? "Removed. The Most ordered section is now empty, so the storefront hides it."
            : `Removed from Most ordered. The section shows ${updated.length} item(s).`,
      });
    } catch (e) {
      setMostOrderedIds(previous);
      setFlash({ kind: "err", text: e instanceof Error ? e.message : "Not saved." });
    } finally {
      setCurationBusy(null);
    }
  }

  // §12: skeleton on the first load only. A filter refetch keeps the toolbar in place.
  if (!loaded) return <AdminTableSkeleton rows={10} cols={6} />;

  return (
    <>
      <div className="adm-top">
        <h2>Menu items</h2>
        <div className="right">
          <Link className="adm-btn adm-btn-save" href="/admin/menu/new">Add item</Link>
        </div>
      </div>
      <p className="adm-lead">
        Sold-out is one tap. Price edits use dollars and store cents. &ldquo;Most ordered&rdquo; puts
        an item in the storefront home page&apos;s band of the same name &mdash; it is a hand-picked
        list, not a sales figure, and an empty list hides the section entirely.
      </p>
      <FlashBar flash={flash} />
      <div className="adm-filters">
        <label className="adm-field">
          Category
          <select value={filters.categoryId} onChange={(e) => setFilters({ ...filters, categoryId: e.target.value })}>
            <option value="">All</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </label>
        <label className="adm-field">
          Sold out
          <select value={filters.isSoldOut} onChange={(e) => setFilters({ ...filters, isSoldOut: e.target.value })}>
            <option value="">All</option>
            <option value="true">Sold out</option>
            <option value="false">Available</option>
          </select>
        </label>
        <label className="adm-field">
          Price flag
          <select value={filters.isUnverifiedPrice} onChange={(e) => setFilters({ ...filters, isUnverifiedPrice: e.target.value })}>
            <option value="">All</option>
            <option value="true">Unverified</option>
          </select>
        </label>
        <label className="adm-field">
          Search
          <input value={filters.q} onChange={(e) => setFilters({ ...filters, q: e.target.value })} />
        </label>
        <button type="button" className="adm-btn adm-btn-ghost" onClick={load}>Refresh</button>
        <button
          type="button"
          className="adm-btn adm-btn-warn"
          onClick={async () => {
            try {
              const r = await adminApi<{ cleared: number }>("/api/internal/admin/menu/sold-out/clear", { method: "POST" });
              setFlash({ kind: "ok", text: `Cleared sold-out on ${r.cleared} item(s).` });
              load();
            } catch (e) {
              setFlash({ kind: "err", text: e instanceof Error ? e.message : "Failed" });
            }
          }}
        >
          Clear all sold-out
        </button>
      </div>
      <div className="adm-table-wrap">
        <table className="adm-table">
          <thead>
            <tr>
              <th>Item</th>
              <th>Category</th>
              <th>Price</th>
              <th>Flags</th>
              <th>Sold out</th>
              <th>Most ordered</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={String(item.id)}>
                <td>
                  <Link className="adm-link" href={`/admin/menu/${item.id}`}>{String(item.name)}</Link>
                </td>
                <td>{String((item.category as { name?: string } | undefined)?.name ?? "")}</td>
                <td className="adm-money">{money(Number(item.basePriceCents))}</td>
                <td>
                  {item.isUnverifiedPrice ? <span className="adm-badge adm-badge-hot">unverified</span> : null}{" "}
                  {item.isActive ? null : <span className="adm-badge">inactive</span>}
                </td>
                <td>
                  <button
                    type="button"
                    className={item.isSoldOut ? "adm-btn adm-btn-danger" : "adm-btn adm-btn-ghost"}
                    onClick={async () => {
                      try {
                        await adminApi(`/api/internal/admin/menu/items/${item.id}/sold-out`, {
                          method: "POST",
                          body: JSON.stringify({ isSoldOut: !item.isSoldOut }),
                        });
                        load();
                      } catch (e) {
                        setFlash({ kind: "err", text: e instanceof Error ? e.message : "Failed" });
                      }
                    }}
                  >
                    {item.isSoldOut ? "Sold out" : "Available"}
                  </button>
                </td>
                <td>
                  {/* The design's toggle. The column header carries the meaning in words, so the
                      switch never has to say it in colour alone. */}
                  <button
                    type="button"
                    className="toggle"
                    aria-pressed={mostOrderedIds.includes(String(item.id))}
                    aria-label={
                      mostOrderedIds.includes(String(item.id))
                        ? `Remove ${String(item.name)} from Most ordered`
                        : `Add ${String(item.name)} to Most ordered`
                    }
                    disabled={curationBusy !== null}
                    onClick={() =>
                      void toggleMostOrdered(
                        String(item.id),
                        !mostOrderedIds.includes(String(item.id)),
                      )
                    }
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function CurationView() {
  const [items, setItems] = useState<Array<{ id: string; name: string }>>([]);
  const [loaded, setLoaded] = useState(false);
  const [featured, setFeatured] = useState<string[]>([]);
  // The list as the server last gave it to us. This screen is a controlled listbox rather than a
  // form, so `useFormSaveBar` has nothing to watch — dirty is "the selection differs from saved".
  const [saved, setSaved] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [flash, setFlash] = useFlash();
  useEffect(() => {
    adminApi<Array<{ id: string; name: string }>>("/api/internal/admin/menu/items")
      .then(setItems)
      .catch(() => undefined)
      .finally(() => setLoaded(true));
    adminApi<{ featured: Array<{ id: string }> }>("/api/internal/admin/menu/curation")
      .then((d) => {
        const ids = d.featured.map((i) => i.id);
        setFeatured(ids);
        setSaved(ids);
      })
      .catch((e: unknown) => setFlash({ kind: "err", text: e instanceof Error ? e.message : "Failed" }));
  }, [setFlash]);
  // Order matters — the list is "top to bottom" — so this is a positional compare, not a set one.
  const dirty = featured.length !== saved.length || featured.some((id, i) => id !== saved[i]);
  async function save(ids: string[]) {
    setBusy(true);
    try {
      await adminApi("/api/internal/admin/menu/curation", {
        method: "PUT",
        body: JSON.stringify({ kind: "featured", itemIds: ids }),
      });
      setSaved(ids);
      setFlash({ kind: "ok", text: "Featured list saved." });
    } catch (e) {
      setFlash({ kind: "err", text: e instanceof Error ? e.message : "Not saved." });
    } finally {
      setBusy(false);
    }
  }
  // §12: skeleton on the first load only.
  if (!loaded) return <AdminViewSkeleton />;

  return (
    <>
      <h1 className="adm-h1">Featured</h1>
      <p className="adm-lead">
        A manual list. An empty list hides the section. Most ordered moved to a toggle on each row
        of the <Link className="adm-link" href="/admin/menu">Menu</Link> table &mdash; two controls
        for one list is how the two disagree.
      </p>
      <FlashBar flash={flash} />
      <div className="adm-panel" style={{ maxWidth: 560 }}>
        <h3>Featured (top to bottom)</h3>
        <select
          className="adm-select"
          multiple
          size={8}
          value={featured}
          onChange={(e) => setFeatured([...e.target.selectedOptions].map((o) => o.value))}
        >
          {items.map((i) => (
            <option key={i.id} value={i.id}>{i.name}</option>
          ))}
        </select>
      </div>
      <SaveBar
        open={dirty}
        busy={busy}
        label="Save featured"
        onSave={() => void save(featured)}
        onDiscard={() => setFeatured(saved)}
      >
        {featured.length === 0
          ? "The featured band will be hidden — nothing is selected."
          : `${featured.length} item${featured.length === 1 ? "" : "s"} selected.`}
      </SaveBar>
    </>
  );
}

function NewItemView() {
  const router = useRouter();
  const [categories, setCategories] = useState<Array<{ id: string; name: string }>>([]);
  const [loaded, setLoaded] = useState(false);
  const [flash, setFlash] = useFlash();
  useEffect(() => {
    adminApi<Array<{ id: string; name: string }>>("/api/internal/admin/menu/categories")
      .then(setCategories)
      .catch((e: unknown) => setFlash({ kind: "err", text: e instanceof Error ? e.message : "Failed" }))
      .finally(() => setLoaded(true));
  }, [setFlash]);
  if (!loaded) return <AdminFormSkeleton fields={6} />;
  return (
    <>
      <div className="adm-top">
        <h1 className="adm-h1">New menu item</h1>
        <div className="right">
          <Link className="adm-btn adm-btn-ghost" href="/admin/menu">Back to menu</Link>
        </div>
      </div>
      <p className="adm-lead">
        Name, category, and price are enough to create the item. You can add a photo, description,
        and modifier groups on the next screen.
      </p>
      <FlashBar flash={flash} />
      {categories.length === 0 ? (
        <p className="adm-warn">
          Create a category first — items must belong to one.{" "}
          <Link className="adm-link" href="/admin/categories">Go to Categories</Link>
        </p>
      ) : (
        <AdminForm
          title="Item details"
          description="Slug is derived from the name unless you set one."
          label="Create item"
          onSubmit={async (formEl) => {
            const form = new FormData(formEl);
            try {
              const created = await adminApi<{ id: string }>("/api/internal/admin/menu/items", {
                method: "POST",
                body: JSON.stringify({
                  name: form.get("name"),
                  categoryId: form.get("categoryId"),
                  price: form.get("price"),
                  boardLabel: form.get("boardLabel") || null,
                  description: form.get("description") || null,
                  slug: form.get("slug") || undefined,
                }),
              });
              router.push(`/admin/menu/${created.id}`);
            } catch (err) {
              setFlash({ kind: "err", text: err instanceof Error ? err.message : "Not saved." });
            }
          }}
        >
          <label className="adm-field">Name<input name="name" required placeholder="6 wing dinner" /></label>
          <label className="adm-field">Board label<input name="boardLabel" placeholder="Optional kitchen label" /></label>
          <label className="adm-field">Price (USD)<input name="price" required placeholder="13.99" /></label>
          <label className="adm-field">
            Category
            <select name="categoryId" required defaultValue={categories[0]?.id ?? ""}>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </label>
          <label className="adm-field">Slug (optional)<input name="slug" placeholder="6-wing-dinner" /></label>
          <label className="adm-field adm-form-wide">
            Description
            <textarea name="description" placeholder="Optional customer-facing description" />
          </label>
        </AdminForm>
      )}
    </>
  );
}

function ItemView({ id }: { id: string }) {
  const [item, setItem] = useState<Record<string, unknown> | null>(null);
  const [categories, setCategories] = useState<Array<{ id: string; name: string }>>([]);
  const [groups, setGroups] = useState<Array<{ id: string; name: string; prompt?: string }>>([]);
  const [flash, setFlash] = useFlash();
  const load = useCallback(() => {
    adminApi<Record<string, unknown>>(`/api/internal/admin/menu/items/${id}`).then(setItem).catch((e: unknown) => setFlash({ kind: "err", text: e instanceof Error ? e.message : "Failed" }));
  }, [id, setFlash]);
  useEffect(() => {
    load();
    adminApi<Array<{ id: string; name: string }>>("/api/internal/admin/menu/categories").then(setCategories).catch(() => undefined);
    adminApi<Array<{ id: string; name: string; prompt?: string }>>("/api/internal/admin/modifiers").then(setGroups).catch(() => undefined);
  }, [load]);
  if (!item) return <AdminFormSkeleton fields={10} />;
  const cents = Number(item.basePriceCents);
  const dollars = `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;
  const bound = ((item.modifierGroups as Array<{ groupId: string; sortOrder: number }>) ?? []).map((b) => b.groupId);
  return (
    <>
      <h1 className="adm-h1">{String(item.name)}</h1>
      <FlashBar flash={flash} />
      <AdminForm
        title="Item details"
        label="Save item"
        onSubmit={async (formEl) => {
          
          const form = new FormData(formEl);
          try {
            await adminApi(`/api/internal/admin/menu/items/${id}`, {
              method: "PATCH",
              body: JSON.stringify({
                name: form.get("name"),
                boardLabel: form.get("boardLabel") || null,
                description: form.get("description") || null,
                price: form.get("price"),
                categoryId: form.get("categoryId"),
                slug: form.get("slug"),
                sortOrder: Number(form.get("sortOrder")),
                isActive: form.get("isActive") === "on",
                isSoldOut: form.get("isSoldOut") === "on",
                isFeatured: form.get("isFeatured") === "on",
                isMostOrdered: form.get("isMostOrdered") === "on",
                // Blank means no limit, which is a real value here rather than a missing one.
                maxQuantityPerOrder: String(form.get("maxQuantityPerOrder") ?? "").trim() === ""
                  ? null
                  : Number(form.get("maxQuantityPerOrder")),
              }),
            });
            setFlash({ kind: "ok", text: "Saved." });
            load();
          } catch (err) {
            setFlash({ kind: "err", text: err instanceof Error ? err.message : "Not saved." });
          }
        }}
      >
        <label className="adm-field">Name<input name="name" defaultValue={String(item.name)} required /></label>
        <label className="adm-field">Board label<input name="boardLabel" defaultValue={String(item.boardLabel ?? "")} /></label>
        <label className="adm-field">Price (USD)<input name="price" defaultValue={dollars} required /></label>
        <label className="adm-field">Slug<input name="slug" defaultValue={String(item.slug)} /></label>
        <label className="adm-field">
          Category
          <select name="categoryId" defaultValue={String(item.categoryId)}>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <label className="adm-field">Sort<input name="sortOrder" type="number" defaultValue={Number(item.sortOrder)} /></label>
        <label className="adm-field">
          Max per order
          <input
            name="maxQuantityPerOrder"
            type="number"
            min={1}
            max={50}
            placeholder="No limit"
            defaultValue={
              item.maxQuantityPerOrder === null || item.maxQuantityPerOrder === undefined
                ? ""
                : Number(item.maxQuantityPerOrder)
            }
          />
          <span className="adm-field-help">
            Most of this item one order may contain. Leave blank for no limit.
          </span>
        </label>
        <label className="adm-field adm-form-wide">Description<textarea name="description" defaultValue={String(item.description ?? "")} /></label>
        <div className="adm-form-wide">
          <p className="adm-muted">Photograph</p>
          {item.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- admin preview of local media
            <img src={String(item.imageUrl)} alt="" style={{ width: 120, height: 120, objectFit: "cover" }} />
          ) : (
            <p className="adm-muted">No photo yet — customers see a placeholder.</p>
          )}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              const body = new FormData();
              body.append("file", file);
              try {
                const res = await fetch(`/api/internal/admin/menu/items/${id}/image`, {
                  method: "POST",
                  body,
                  credentials: "include",
                });
                if (!res.ok) {
                  const j = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
                  throw new Error(j?.error?.message ?? "Upload failed");
                }
                setFlash({ kind: "ok", text: "Photo uploaded." });
                load();
              } catch (err) {
                setFlash({ kind: "err", text: err instanceof Error ? err.message : "Upload failed" });
              }
            }}
          />
          {item.imageUrl ? (
            <button
              type="button"
              className="adm-btn adm-btn-ghost"
              onClick={async () => {
                try {
                  await adminApi(`/api/internal/admin/menu/items/${id}/image`, { method: "DELETE" });
                  setFlash({ kind: "ok", text: "Photo removed from item (file kept for recovery)." });
                  load();
                } catch (err) {
                  setFlash({ kind: "err", text: err instanceof Error ? err.message : "Failed" });
                }
              }}
            >
              Remove photo
            </button>
          ) : null}
        </div>
        <label className="adm-field">Active (on the menu)<input type="checkbox" name="isActive" defaultChecked={Boolean(item.isActive)} /></label>
        <label className="adm-field">Sold out today<input type="checkbox" name="isSoldOut" defaultChecked={Boolean(item.isSoldOut)} /></label>
        <label className="adm-field">Featured<input type="checkbox" name="isFeatured" defaultChecked={Boolean(item.isFeatured)} /></label>
        <label className="adm-field">Most ordered<input type="checkbox" name="isMostOrdered" defaultChecked={Boolean(item.isMostOrdered)} /></label>
        {item.isUnverifiedPrice ? <p className="adm-warn">Placeholder price. Saving a new price clears this flag.</p> : null}
      </AdminForm>
      <h2>Modifier groups on this item</h2>
      <ItemSectionsForm
        key={bound.join(",")}
        itemId={id}
        bound={bound}
        groups={groups}
        onSaved={(text) => {
          setFlash({ kind: "ok", text });
          load();
        }}
        onError={(text) => setFlash({ kind: "err", text })}
      />
    </>
  );
}

/**
 * Which customization sections an item offers, and in what order the customer sees them.
 * Ticked sections save in the order listed, so the arrows set the item-modal order; unticked
 * groups sit below and join at the end when ticked. The order is per item — the same group can
 * come first on one item and last on another.
 */
function ItemSectionsForm({
  itemId,
  bound,
  groups,
  onSaved,
  onError,
}: {
  itemId: string;
  /** Group ids already on the item, in their saved order. */
  bound: string[];
  groups: Array<{ id: string; name: string; prompt?: string }>;
  onSaved: (text: string) => void;
  onError: (text: string) => void;
}) {
  const initialOrder = useCallback(
    () => [...bound, ...groups.map((g) => g.id).filter((gid) => !bound.includes(gid))],
    [bound, groups],
  );
  const [order, setOrder] = useState<string[]>(initialOrder);
  const [checked, setChecked] = useState<Set<string>>(() => new Set(bound));
  // The group list can arrive after the item; fold late arrivals in below what is there.
  useEffect(() => {
    setOrder((prev) => [...prev, ...groups.map((g) => g.id).filter((gid) => !prev.includes(gid))]);
  }, [groups]);
  const byId = new Map(groups.map((g) => [g.id, g]));
  const rows = order.filter((gid) => byId.has(gid));
  // Ticked rows first so the numbering is the customer's order and the arrows never hop a gap.
  const ticked = rows.filter((gid) => checked.has(gid));
  const unticked = rows.filter((gid) => !checked.has(gid));
  const listed = [...ticked, ...unticked];

  const move = (gid: string, delta: -1 | 1, btn: HTMLButtonElement) => {
    const i = ticked.indexOf(gid);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= ticked.length) return;
    const next = [...ticked];
    [next[i], next[j]] = [next[j]!, next[i]!];
    setOrder([...next, ...unticked]);
    // Arrow clicks are not input events; tell the save bar the form changed.
    btn.form?.dispatchEvent(new Event("input", { bubbles: true }));
  };

  return (
    <AdminForm
      title="Customization sections"
      description="Tick the sections this item offers. Use the arrows to set the order customers see them in."
      label="Save sections"
      onDiscard={() => {
        setOrder(initialOrder());
        setChecked(new Set(bound));
      }}
      onSubmit={async () => {
        try {
          await adminApi(`/api/internal/admin/menu/items/${itemId}/bindings`, {
            method: "PUT",
            body: JSON.stringify({ bindings: ticked.map((groupId, i) => ({ groupId, sortOrder: i })) }),
          });
          onSaved("Sections saved.");
        } catch (err) {
          onError(err instanceof Error ? err.message : "Not saved.");
        }
      }}
    >
      <ol className="adm-order-list">
        {listed.map((gid) => {
          const g = byId.get(gid)!;
          const on = checked.has(gid);
          const pos = ticked.indexOf(gid);
          return (
            <li key={gid} className={on ? "adm-order-row" : "adm-order-row is-off"}>
              <span className="adm-order-pos" aria-hidden="true">{on ? pos + 1 : ""}</span>
              <label className="adm-order-label">
                <input
                  type="checkbox"
                  checked={on}
                  onChange={(e) => {
                    const next = new Set(checked);
                    if (e.target.checked) next.add(gid);
                    else next.delete(gid);
                    setChecked(next);
                    // Newly ticked joins the end of the ticked list.
                    setOrder([...ticked.filter((x) => x !== gid), ...(e.target.checked ? [gid] : []), ...unticked.filter((x) => x !== gid), ...(e.target.checked ? [] : [gid])]);
                  }}
                />
                <span>
                  {g.name}
                  {g.prompt && g.prompt !== g.name ? <span className="adm-muted"> · {g.prompt}</span> : null}
                </span>
              </label>
              {on ? (
                <span className="adm-order-arrows">
                  <button
                    type="button"
                    className="adm-btn adm-btn-ghost adm-btn-icon"
                    aria-label={`Move ${g.name} up`}
                    disabled={pos === 0}
                    onClick={(e) => move(gid, -1, e.currentTarget)}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="adm-btn adm-btn-ghost adm-btn-icon"
                    aria-label={`Move ${g.name} down`}
                    disabled={pos === ticked.length - 1}
                    onClick={(e) => move(gid, 1, e.currentTarget)}
                  >
                    ↓
                  </button>
                </span>
              ) : null}
            </li>
          );
        })}
      </ol>
    </AdminForm>
  );
}

function ModifiersView() {
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [loaded, setLoaded] = useState(false);
  const [flash, setFlash] = useFlash();
  const load = () => {
    adminApi<Array<Record<string, unknown>>>("/api/internal/admin/modifiers")
      .then(setRows)
      .catch((e: unknown) => setFlash({ kind: "err", text: e instanceof Error ? e.message : "Failed" }))
      .finally(() => setLoaded(true));
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- load on mount
  useEffect(load, []);

  // §12: skeleton on the first load only.
  if (!loaded) return <AdminTableSkeleton rows={8} cols={5} />;

  return (
    <>
      <h1 className="adm-h1">Modifiers</h1>
      <FlashBar flash={flash} />
      <AdminForm
        title="New modifier group"
        label="Create group"
        onSubmit={async (formEl) => {
          
          const form = new FormData(formEl);
          try {
            await adminApi("/api/internal/admin/modifiers", {
              method: "POST",
              body: JSON.stringify({
                name: form.get("name"),
                prompt: form.get("prompt"),
                minSelect: Number(form.get("minSelect")),
                maxSelect: Number(form.get("maxSelect")),
                isRequired: form.get("isRequired") === "on",
              }),
            });
            setFlash({ kind: "ok", text: "Group created." });
            formEl.reset();
            load();
          } catch (err) {
            setFlash({ kind: "err", text: err instanceof Error ? err.message : "Not saved." });
          }
        }}
      >
        <label className="adm-field">Internal name<input name="name" required /></label>
        <label className="adm-field">Customer prompt<input name="prompt" required /></label>
        <label className="adm-field">Min<input name="minSelect" type="number" defaultValue={0} /></label>
        <label className="adm-field">Max<input name="maxSelect" type="number" defaultValue={1} /></label>
        <label className="adm-field">Required<input type="checkbox" name="isRequired" /></label>
      </AdminForm>
      <div className="adm-table-wrap">
        <table className="adm-table">
          <thead><tr><th>Name</th><th>Prompt</th><th>Select</th><th>Items</th><th></th></tr></thead>
          <tbody>
            {rows.map((g) => (
              <tr key={String(g.id)}>
                <td><Link className="adm-link" href={`/admin/modifiers/${g.id}`}>{String(g.name)}</Link></td>
                <td>{String(g.prompt)}</td>
                <td>{String(g.minSelect)}–{String(g.maxSelect)}</td>
                <td>{String((g._count as { items?: number } | undefined)?.items ?? "")}</td>
                <td>{g.isProvisional ? <span className="adm-badge adm-badge-hot">provisional</span> : null}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function GroupView({ id }: { id: string }) {
  const [group, setGroup] = useState<Record<string, unknown> | null>(null);
  const [allItems, setAllItems] = useState<Array<{ id: string; name: string }>>([]);
  const [flash, setFlash] = useFlash();
  const load = useCallback(() => {
    adminApi<Record<string, unknown>>(`/api/internal/admin/modifiers/${id}`).then(setGroup).catch((e: unknown) => setFlash({ kind: "err", text: e instanceof Error ? e.message : "Failed" }));
  }, [id, setFlash]);
  useEffect(() => {
    load();
    adminApi<Array<{ id: string; name: string }>>("/api/internal/admin/menu/items").then((rows) => setAllItems(rows as Array<{ id: string; name: string }>)).catch(() => undefined);
  }, [load]);
  if (!group) return <AdminFormSkeleton fields={4} />;
  const options = (group.options as Array<Record<string, unknown>>) ?? [];
  const offering = ((group.items as Array<{ itemId: string }>) ?? []).map((b) => b.itemId);
  return (
    <>
      <h1 className="adm-h1">{String(group.name)}</h1>
      <FlashBar flash={flash} />
      {group.isProvisional ? <p className="adm-warn">Provisional group. Saving the prompt or selection counts clears this flag.</p> : null}
      <p className="adm-warn">
        This group is on {offering.length} item{offering.length === 1 ? "" : "s"}. Saving changes those items together.
      </p>
      <AdminForm
        title="Group details"
        label="Save group"
        onSubmit={async (formEl) => {
          
          const form = new FormData(formEl);
          try {
            await adminApi(`/api/internal/admin/modifiers/${id}`, {
              method: "PATCH",
              body: JSON.stringify({
                name: form.get("name"),
                prompt: form.get("prompt"),
                minSelect: Number(form.get("minSelect")),
                maxSelect: Number(form.get("maxSelect")),
                isRequired: form.get("isRequired") === "on",
                isActive: form.get("isActive") === "on",
              }),
            });
            setFlash({ kind: "ok", text: "Saved." });
            load();
          } catch (err) {
            setFlash({ kind: "err", text: err instanceof Error ? err.message : "Not saved." });
          }
        }}
      >
        <label className="adm-field">Name<input name="name" defaultValue={String(group.name)} /></label>
        <label className="adm-field">Prompt<input name="prompt" defaultValue={String(group.prompt)} /></label>
        <label className="adm-field">Min<input name="minSelect" type="number" defaultValue={Number(group.minSelect)} /></label>
        <label className="adm-field">Max<input name="maxSelect" type="number" defaultValue={Number(group.maxSelect)} /></label>
        <label className="adm-field">Required<input type="checkbox" name="isRequired" defaultChecked={Boolean(group.isRequired)} /></label>
        <label className="adm-field">Active<input type="checkbox" name="isActive" defaultChecked={Boolean(group.isActive)} /></label>
      </AdminForm>
      <h2>Options</h2>
      <AdminForm
        title="New option"
        label="Add option"
        onSubmit={async (formEl) => {
          
          const form = new FormData(formEl);
          try {
            await adminApi(`/api/internal/admin/modifiers/${id}/options`, {
              method: "POST",
              body: JSON.stringify({ name: form.get("name"), price: form.get("price") || "0" }),
            });
            formEl.reset();
            load();
          } catch (err) {
            setFlash({ kind: "err", text: err instanceof Error ? err.message : "Not saved." });
          }
        }}
      >
        <label className="adm-field">Name<input name="name" required /></label>
        <label className="adm-field">Price delta<input name="price" defaultValue="0.00" /></label>
      </AdminForm>
      <div className="adm-table-wrap">
        <table className="adm-table">
          <thead><tr><th>Name</th><th>Delta</th><th></th></tr></thead>
          <tbody>
            {options.map((o) => (
              <tr key={String(o.id)}>
                <td>{String(o.name)}</td>
                <td className="adm-money">{money(Number(o.priceDeltaCents))}</td>
                <td>
                  <button
                    type="button"
                    className="adm-btn adm-btn-ghost"
                    onClick={async () => {
                      await adminApi(`/api/internal/admin/modifiers/options/${o.id}`, {
                        method: "PATCH",
                        body: JSON.stringify({ isSoldOut: !o.isSoldOut }),
                      });
                      load();
                    }}
                  >
                    {o.isSoldOut ? "Sold out" : "Available"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h2>Items offering this group</h2>
      <AdminForm
        title="Items offering this group"
        label="Save offering items"
        onSubmit={async (formEl) => {
          
          const selected = [...formEl.querySelectorAll<HTMLInputElement>("input[name=item]:checked")].map((el, i) => ({
            itemId: el.value,
            sortOrder: i,
          }));
          try {
            await adminApi(`/api/internal/admin/modifiers/${id}/bindings`, {
              method: "PUT",
              body: JSON.stringify({ bindings: selected }),
            });
            setFlash({ kind: "ok", text: "Item list saved." });
          } catch (err) {
            setFlash({ kind: "err", text: err instanceof Error ? err.message : "Not saved." });
          }
        }}
      >
        {allItems.slice(0, 87).map((it) => (
          <label key={it.id} className="adm-field">
            {it.name}
            <input type="checkbox" name="item" value={it.id} defaultChecked={offering.includes(it.id)} />
          </label>
        ))}
      </AdminForm>
    </>
  );
}

function StoreView({ role }: { role: string }) {
  const { setTimezone } = useAdminSession();
  const [data, setData] = useState<{
    config: Record<string, unknown>;
    hours: Array<Record<string, unknown>>;
    closures: Array<Record<string, unknown>>;
  } | null>(null);
  const [flash, setFlash] = useFlash();
  const owner = role === "OWNER";
  const load = () => {
    adminApi<{ config: Record<string, unknown>; hours: Array<Record<string, unknown>>; closures: Array<Record<string, unknown>> }>(
      "/api/internal/admin/store",
    ).then(setData).catch((e: unknown) => setFlash({ kind: "err", text: e instanceof Error ? e.message : "Failed" }));
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- load on mount
  useEffect(load, []);

  /**
   * The storefront hero's background image. Same content-addressed pipeline as menu-item and
   * category images. Absent, the hero is the plain paper band the design draws; present, the
   * storefront lays a paper-tinted scrim over it so the poster headline stays readable.
   */
  async function setHeroImage(file: File | null) {
    try {
      if (file) {
        const body = new FormData();
        body.append("file", file);
        await adminApi("/api/internal/admin/store/hero-image", { method: "POST", body });
        setFlash({ kind: "ok", text: "Hero banner set. The storefront home page shows it now." });
      } else {
        await adminApi("/api/internal/admin/store/hero-image", { method: "DELETE" });
        setFlash({ kind: "ok", text: "Hero banner removed. The hero falls back to plain paper." });
      }
      load();
    } catch (e) {
      setFlash({ kind: "err", text: e instanceof Error ? e.message : "Not saved." });
    }
  }

  if (!data) return <AdminFormSkeleton fields={12} />;
  const c = data.config;
  const heroImageUrl = (c.heroImageUrl as string | null) ?? null;
  return (
    <>
      <h1 className="adm-h1">Store</h1>
      <FlashBar flash={flash} />

      <div className="adm-panel" style={{ marginBottom: "1.25rem" }}>
        <h3>Hero banner</h3>
        <p className="adm-lead" style={{ marginBottom: 12 }}>
          The image behind the headline on the storefront home page. Landscape reads best &mdash;
          it is cropped to fill. With no banner the hero is plain paper, which is the design&apos;s
          default.
        </p>
        {heroImageUrl ? (
          <img src={heroImageUrl} alt="" className="adm-hero-preview" />
        ) : (
          <p className="adm-muted" style={{ marginBottom: 12 }}>No banner set.</p>
        )}
        <div className="adm-toolbar" style={{ marginBottom: 0 }}>
          <label className="adm-btn">
            {heroImageUrl ? "Replace banner" : "Upload banner"}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0] ?? null;
                e.target.value = "";
                if (f) void setHeroImage(f);
              }}
            />
          </label>
          {heroImageUrl ? (
            <button type="button" className="adm-btn adm-btn-ghost" onClick={() => void setHeroImage(null)}>
              Remove banner
            </button>
          ) : null}
        </div>
      </div>

      <AdminForm
        title="Store details"
        label="Save store"
        onSubmit={async (formEl) => {
          
          const form = new FormData(formEl);
          const payload: Record<string, unknown> = {
            storeName: form.get("storeName"),
            addressLine1: form.get("addressLine1"),
            city: form.get("city"),
            state: form.get("state"),
            postalCode: form.get("postalCode"),
            contactPhone: form.get("contactPhone"),
            timezone: form.get("timezone"),
            orderNumberPrefix: form.get("orderNumberPrefix"),
            orderNumberResetHour: Number(form.get("orderNumberResetHour")),
            orderNumberPadWidth: Number(form.get("orderNumberPadWidth")),
            normalPrepMinutes: Number(form.get("normalPrepMinutes")),
            busyPrepMinutes: Number(form.get("busyPrepMinutes")),
            isBusy: form.get("isBusy") === "on",
            acceptingOrders: form.get("acceptingOrders") === "on",
            notAcceptingMessage: form.get("notAcceptingMessage") || null,
            closedMessage: form.get("closedMessage") || null,
            prepEstimatePhrase: form.get("prepEstimatePhrase") || null,
            announcementText: form.get("announcementText") || null,
            announcementStartsAt: form.get("announcementStartsAt") || null,
            announcementEndsAt: form.get("announcementEndsAt") || null,
            managerAlertPhone: form.get("managerAlertPhone") || null,
            managerAlertEmail: form.get("managerAlertEmail") || null,
            deliveryEnabled: form.get("deliveryEnabled") === "on",
            deliveryUrl: String(form.get("deliveryUrl") ?? "").trim() || null,
          };
          if (owner) {
            payload.taxRateBps = Number(form.get("taxRateBps"));
            payload.taxAppliedPreDiscount = form.get("taxAppliedPreDiscount") === "on";
            payload.tippingEnabled = form.get("tippingEnabled") === "on";
            payload.tipPresetsBps = String(form.get("tipPresetsBps") ?? "")
              .split(",")
              .map((s) => Number(s.trim()))
              .filter((n) => Number.isInteger(n));
            payload.defaultTipPresetIndex = Number(form.get("defaultTipPresetIndex"));
          }
          try {
            await adminApi("/api/internal/admin/store", { method: "PATCH", body: JSON.stringify(payload) });
            setTimezone(String(payload.timezone));
            setFlash({ kind: "ok", text: "Store saved. Storefront will use this on the next request." });
            load();
          } catch (err) {
            setFlash({ kind: "err", text: err instanceof Error ? err.message : "Not saved." });
          }
        }}
      >
        <label className="adm-field">Name<input name="storeName" defaultValue={String(c.storeName)} /></label>
        <label className="adm-field">Address<input name="addressLine1" defaultValue={String(c.addressLine1)} /></label>
        <label className="adm-field">City<input name="city" defaultValue={String(c.city)} /></label>
        <label className="adm-field">State<input name="state" defaultValue={String(c.state)} /></label>
        <label className="adm-field">Postal<input name="postalCode" defaultValue={String(c.postalCode)} /></label>
        <label className="adm-field">Contact phone<input name="contactPhone" defaultValue={String(c.contactPhone)} /></label>
        <label className="adm-field">
          Timezone
          <select name="timezone" defaultValue={String(c.timezone)}>
            {/* A value set before this list existed stays selectable rather than silently changing. */}
            {US_TIMEZONES.some((z) => z.value === c.timezone) ? null : (
              <option value={String(c.timezone)}>{String(c.timezone)}</option>
            )}
            {US_TIMEZONES.map((z) => <option key={z.value} value={z.value}>{z.label}</option>)}
          </select>
        </label>
        <label className="adm-field">Order prefix<input name="orderNumberPrefix" defaultValue={String(c.orderNumberPrefix)} /></label>
        <p className="adm-warn">Changing the prefix or reset hour changes what prints on the next paid ticket. Do not change mid-service unless you mean to.</p>
        <label className="adm-field">Reset hour<input name="orderNumberResetHour" type="number" defaultValue={Number(c.orderNumberResetHour)} /></label>
        <label className="adm-field">Pad width<input name="orderNumberPadWidth" type="number" defaultValue={Number(c.orderNumberPadWidth)} /></label>
        <label className="adm-field">Normal prep<input name="normalPrepMinutes" type="number" defaultValue={Number(c.normalPrepMinutes)} /></label>
        <label className="adm-field">Busy prep<input name="busyPrepMinutes" type="number" defaultValue={Number(c.busyPrepMinutes)} /></label>
        <label className="adm-field">Busy now<input type="checkbox" name="isBusy" defaultChecked={Boolean(c.isBusy)} /></label>
        <label className="adm-field">Accepting orders<input type="checkbox" name="acceptingOrders" defaultChecked={Boolean(c.acceptingOrders)} /></label>
        <label className="adm-field adm-form-wide">Not-accepting (paused) message<input name="notAcceptingMessage" defaultValue={String(c.notAcceptingMessage ?? "")} /></label>
        <label className="adm-field adm-form-wide">Closed message<input name="closedMessage" defaultValue={String(c.closedMessage ?? "")} /></label>
        <label className="adm-field adm-form-wide">Prep estimate phrasing (use {"{minutes}"})<input name="prepEstimatePhrase" defaultValue={String(c.prepEstimatePhrase ?? "about {minutes} min")} /></label>
        <label className="adm-field adm-form-wide">Announcement (plain text, max 280)<input name="announcementText" defaultValue={String(c.announcementText ?? "")} maxLength={280} /></label>
        <label className="adm-field">Announcement starts<input name="announcementStartsAt" type="datetime-local" defaultValue={c.announcementStartsAt ? String(c.announcementStartsAt).slice(0, 16) : ""} /></label>
        <label className="adm-field">Announcement ends<input name="announcementEndsAt" type="datetime-local" defaultValue={c.announcementEndsAt ? String(c.announcementEndsAt).slice(0, 16) : ""} /></label>
        <label className="adm-field">Manager alert phone<input name="managerAlertPhone" defaultValue={String(c.managerAlertPhone ?? "")} /></label>
        <label className="adm-field">Manager alert email<input name="managerAlertEmail" defaultValue={String(c.managerAlertEmail ?? "")} /></label>
        <label className="adm-field">Show &ldquo;Order delivery&rdquo; button<input type="checkbox" name="deliveryEnabled" defaultChecked={Boolean(c.deliveryEnabled)} /></label>
        <label className="adm-field adm-form-wide">
          Delivery link (opens in a new tab)
          <input name="deliveryUrl" type="url" inputMode="url" placeholder="https://www.doordash.com/store/…" defaultValue={String(c.deliveryUrl ?? "")} maxLength={500} />
        </label>
        {owner ? (
          <>
            <p className="adm-warn">Tax rate is in basis points (1010 = 10.10%). A mistyped rate charges every future customer until you notice. Historical orders keep the rate snapshotted at purchase.</p>
            <label className="adm-field">Tax bps<input name="taxRateBps" type="number" defaultValue={Number(c.taxRateBps)} /></label>
            <label className="adm-field">Tax pre-discount<input type="checkbox" name="taxAppliedPreDiscount" defaultChecked={Boolean(c.taxAppliedPreDiscount)} /></label>
            <label className="adm-field">Tipping on<input type="checkbox" name="tippingEnabled" defaultChecked={Boolean(c.tippingEnabled)} /></label>
            <label className="adm-field">Tip presets bps<input name="tipPresetsBps" defaultValue={(c.tipPresetsBps as number[]).join(", ")} /></label>
            <label className="adm-field">Default tip index<input name="defaultTipPresetIndex" type="number" defaultValue={Number(c.defaultTipPresetIndex)} /></label>
          </>
        ) : (
          <p className="adm-muted adm-form-wide">Tax and tip settings are owner-only.</p>
        )}
      </AdminForm>
      <h2>Weekly hours</h2>
      <HoursEditor hours={data.hours} onSaved={load} setFlash={setFlash} />
      <h2>Closure dates</h2>
      <AdminForm
        title="New closure"
        label="Add closure"
        onSubmit={async (formEl) => {
          
          const form = new FormData(formEl);
          try {
            await adminApi("/api/internal/admin/store/closures", {
              method: "POST",
              body: JSON.stringify({ date: form.get("date"), reason: form.get("reason") }),
            });
            load();
          } catch (err) {
            setFlash({ kind: "err", text: err instanceof Error ? err.message : "Not saved." });
          }
        }}
      >
        <label className="adm-field">Date<input name="date" type="date" required /></label>
        <label className="adm-field">Reason<input name="reason" /></label>
      </AdminForm>
      <ul>
        {data.closures.map((cl) => (
          <li key={String(cl.id)}>
            {String(cl.date).slice(0, 10)} — {String(cl.reason ?? "")}{" "}
            <button
              type="button"
              className="adm-btn adm-btn-ghost"
              onClick={async () => {
                await adminApi(`/api/internal/admin/store/closures/${cl.id}`, { method: "DELETE" });
                load();
              }}
            >
              Remove
            </button>
          </li>
        ))}
      </ul>
      <TradingOverridesPanel setFlash={setFlash} />
    </>
  );
}

function TradingOverridesPanel({ setFlash }: { setFlash: (f: Flash) => void }) {
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const load = () => {
    adminApi<Array<Record<string, unknown>>>("/api/internal/admin/store/overrides")
      .then(setRows)
      .catch((e: unknown) => setFlash({ kind: "err", text: e instanceof Error ? e.message : "Failed" }));
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- load on mount
  useEffect(load, []);
  return (
    <>
      <h2>Temporary trading overrides</h2>
      <p className="adm-lead">
        Overrides expire by themselves at the end of the business date. Precedence: accepting-orders switch
        beats override; override beats the weekly schedule.
      </p>
      <AdminForm
        title="New override"
        label="Apply override"
        onSubmit={async (formEl) => {
          
          const form = new FormData(formEl);
          try {
            await adminApi("/api/internal/admin/store/overrides", {
              method: "POST",
              body: JSON.stringify({
                kind: form.get("kind"),
                businessDate: form.get("businessDate") || undefined,
                openTime: form.get("openTime") || null,
                closeTime: form.get("closeTime") || null,
                customerMessage: form.get("customerMessage") || null,
              }),
            });
            setFlash({ kind: "ok", text: "Override applied." });
            formEl.reset();
            load();
          } catch (err) {
            setFlash({ kind: "err", text: err instanceof Error ? err.message : "Not saved." });
          }
        }}
      >
        <label className="adm-field">
          Kind
          <select name="kind" required>
            <option value="CLOSE_EARLY">Close early</option>
            <option value="OPEN_LATE">Open late</option>
            <option value="CLOSED_REST_OF_DAY">Closed rest of day</option>
            <option value="OPEN_ANYWAY">Open anyway</option>
          </select>
        </label>
        <label className="adm-field">Business date<input name="businessDate" type="date" /></label>
        <label className="adm-field">Open / late-open time<input name="openTime" placeholder="11:00" /></label>
        <label className="adm-field">Close / early-close time<input name="closeTime" placeholder="19:00" /></label>
        <label className="adm-field adm-form-wide">Customer message<input name="customerMessage" maxLength={280} /></label>
      </AdminForm>
      <ul>
        {rows.map((o) => (
          <li key={String(o.id)} className="adm-warn" style={{ marginBottom: "0.5rem" }}>
            <strong>{String(o.kind)}</strong> on {String(o.businessDate)} — lapses{" "}
            {String(o.expiresAt)}{" "}
            <button
              type="button"
              className="adm-btn adm-btn-danger"
              onClick={async () => {
                await adminApi(`/api/internal/admin/store/overrides/${o.id}/cancel`, { method: "POST" });
                load();
              }}
            >
              Cancel now
            </button>
          </li>
        ))}
        {rows.length === 0 ? <li className="adm-muted">No active overrides.</li> : null}
      </ul>
    </>
  );
}

function HoursEditor({
  hours,
  onSaved,
  setFlash,
}: {
  hours: Array<Record<string, unknown>>;
  onSaved: () => void;
  setFlash: (f: Flash) => void;
}) {
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  return (
    <AdminForm
        title="Weekly hours"
        label="Save hours"
        onSubmit={async (formEl) => {
        
        const rows = hours.map((h) => {
          const d = Number(h.dayOfWeek);
          const form = formEl;
          const closed = (form.elements.namedItem(`closed-${d}`) as HTMLInputElement).checked;
          return {
            dayOfWeek: d,
            isClosed: closed,
            openTime: (form.elements.namedItem(`open-${d}`) as HTMLInputElement).value || null,
            closeTime: (form.elements.namedItem(`close-${d}`) as HTMLInputElement).value || null,
          };
        });
        try {
          await adminApi("/api/internal/admin/store/hours", { method: "PUT", body: JSON.stringify({ rows }) });
          setFlash({ kind: "ok", text: "Hours saved." });
          onSaved();
        } catch (err) {
          setFlash({ kind: "err", text: err instanceof Error ? err.message : "Not saved." });
        }
      }}
      >
      {hours.map((h) => {
        const d = Number(h.dayOfWeek);
        return (
          <div key={d} className="adm-field">
            {days[d]}
            <input name={`open-${d}`} defaultValue={String(h.openTime ?? "11:00")} />
            <input name={`close-${d}`} defaultValue={String(h.closeTime ?? "21:00")} />
            <label>Closed <input type="checkbox" name={`closed-${d}`} defaultChecked={Boolean(h.isClosed)} /></label>
          </div>
        );
      })}
    </AdminForm>
  );
}

type OrdersListResponse = {
  orders: Array<Record<string, unknown>>;
  page: number;
  pageSize: number;
  total: number;
  pageCount: number;
};

/**
 * Change 003 (TR-019): every paid order, newest first, 25 a page, full contacts and items; an order opens in
 * place with its full view and actions. The address (`?page=&status=&q=`) defines the list, so refresh, Back
 * and Forward return to the same view. Wrapped in <Suspense> by the section switch (useSearchParams).
 */
function OrdersView({ timezone }: { timezone: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const query = useMemo(() => parseOrdersQuery(searchParams), [searchParams]);
  const canonical = ordersQueryToSearch(query);
  const [data, setData] = useState<OrdersListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [flash, setFlash] = useFlash();
  const [draft, setDraft] = useState(query.q ?? "");
  const [openId, setOpenId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const go = useCallback(
    (next: OrdersQuery, mode: "push" | "replace") => {
      const search = ordersQueryToSearch(next);
      const url = search ? `${pathname}?${search}` : pathname;
      if (mode === "push") router.push(url);
      else router.replace(url);
    },
    [pathname, router],
  );

  // Back/Forward change the address: the search box follows it, and any open order closes.
  useEffect(() => {
    setDraft(query.q ?? "");
  }, [query.q]);
  useEffect(() => {
    setOpenId(null);
  }, [canonical]);

  // A non-canonical address (`?page=abc`, `?page=1`, unknown status) is rewritten once to its canonical form.
  useEffect(() => {
    if (searchParams.toString() !== canonical) go(query, "replace");
  }, [searchParams, canonical, query, go]);

  // One load per address; a newer load aborts the older one, so a late response is dropped.
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    adminApi<OrdersListResponse>(`/api/internal/admin/orders?${canonical}`, { signal: controller.signal })
      .then((d) => {
        setData(d);
        // The server clamps a page past the end; correct the address to the page it served.
        if (d.page !== query.page) go({ ...query, page: d.page }, "replace");
      })
      .catch((e: unknown) => {
        if (!controller.signal.aborted) setFlash({ kind: "err", text: e instanceof Error ? e.message : "Failed" });
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
    // `query` and `go` follow `canonical`; loading again on their identity would double-fetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canonical]);

  const patchRow = useCallback((order: Record<string, unknown>) => {
    setData((d) =>
      d
        ? {
            ...d,
            orders: d.orders.map((o) =>
              o.id === order.id
                ? {
                    ...o,
                    status: order.status,
                    paymentStatus: order.paymentStatus,
                    refundedCents: order.refundedCents,
                    reservedRefundCents: order.reservedRefundCents,
                    remainingRefundableCents: order.remainingRefundableCents,
                  }
                : o,
            ),
          }
        : d,
    );
  }, []);

  const toggle = (id: string) => {
    if (busy) return;
    setOpenId((prev) => (prev === id ? null : id));
  };

  // §12: skeleton on the first load only; later loads keep the rows and show a thin line.
  if (!data) return <AdminTableSkeleton rows={10} cols={8} />;

  const empty =
    data.total === 0
      ? query.q
        ? `No orders match "${query.q}".`
        : query.status
          ? "No orders with this status."
          : "No paid orders yet."
      : null;

  return (
    <>
      <h1 className="adm-h1">Orders</h1>
      <p className="adm-lead">Every paid order, newest first. Open an order to see its details and actions.</p>
      <FlashBar flash={flash} />
      <form
        className="adm-toolbar"
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy) go({ page: 1, status: query.status, q: draft.trim() || undefined }, "replace");
        }}
      >
        <label className="adm-field">
          Search
          <input
            value={draft}
            disabled={busy}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="number, name, phone, email"
            maxLength={100}
          />
        </label>
        <button type="submit" className="adm-btn" disabled={busy}>Search</button>
        {query.q ? (
          <button
            type="button"
            className="adm-btn adm-btn-ghost"
            disabled={busy}
            onClick={() => go({ page: 1, status: query.status }, "replace")}
          >
            Clear search
          </button>
        ) : null}
        <label className="adm-field">
          Status
          <select
            value={query.status ? query.status.toLowerCase() : ""}
            disabled={busy}
            onChange={(e) => {
              const status = parseOrdersQuery(new URLSearchParams({ status: e.target.value })).status;
              go({ page: 1, status, q: query.q }, "replace");
            }}
          >
            {ORDER_STATUS_FILTERS.map((f) => (
              <option key={f.value} value={f.value}>{f.label}</option>
            ))}
          </select>
        </label>
      </form>
      <p className="adm-muted adm-orders-count">
        {data.total === 1 ? "1 order" : `${data.total} orders`}
        {loading ? " · Loading…" : ""}
      </p>
      {empty ? (
        <p className="adm-muted">{empty}</p>
      ) : (
        <ul className="adm-orders">
          <li className="adm-orders-head" aria-hidden="true">
            <span>Order</span><span>Placed</span><span>Customer</span><span>Phone</span><span>Email</span>
            <span>Items</span><span>Status</span><span className="adm-money">Total</span>
          </li>
          {data.orders.map((o) => {
            const id = String(o.id);
            const open = openId === id;
            const phone = String(o.customerPhone ?? "");
            const email = String(o.customerEmail ?? "");
            const stop = (e: { stopPropagation: () => void }) => e.stopPropagation();
            return (
              <li key={id} className={open ? "adm-orders-item is-open" : "adm-orders-item"}>
                <div
                  className="adm-ol-row"
                  role="button"
                  tabIndex={0}
                  aria-expanded={open}
                  aria-controls={`order-panel-${id}`}
                  aria-disabled={busy || undefined}
                  onClick={() => toggle(id)}
                  onKeyDown={(e) => {
                    if (e.target !== e.currentTarget) return;
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      toggle(id);
                    }
                  }}
                >
                  <span className="adm-ol-num"><span className="chip">{o.orderNumber ? String(o.orderNumber) : "—"}</span></span>
                  <span className="adm-ol-placed">{formatStoreDateTime(String(o.createdAt), timezone)}</span>
                  <span className="adm-ol-name">{String(o.customerFirstName)} {String(o.customerLastName)}</span>
                  <span className="adm-ol-phone">
                    {phone ? <a className="adm-link" href={`tel:${phone}`} onClick={stop} onKeyDown={stop}>{phone}</a> : "—"}
                  </span>
                  <span className="adm-ol-email">
                    {email ? <a className="adm-link" href={`mailto:${email}`} onClick={stop} onKeyDown={stop}>{email}</a> : "—"}
                  </span>
                  <span className="adm-ol-items">{String(o.itemsLine ?? "") || "—"}</span>
                  <span className="adm-ol-status"><StatusBadge status={String(o.status)} /></span>
                  <span className="adm-ol-total adm-money">
                    {money(Number(o.totalCents))}
                    {o.paidAt ? null : <span className="badge badge-neutral adm-ol-unpaid">Not paid</span>}
                  </span>
                </div>
                {open ? (
                  <div id={`order-panel-${id}`} className="adm-ol-panel">
                    <OrderDetail
                      id={id}
                      timezone={timezone}
                      embedded
                      onChanged={patchRow}
                      onBusyChange={setBusy}
                      onClose={() => setOpenId(null)}
                    />
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      {data.pageCount > 1 ? (
        <nav className="adm-pager" aria-label="Pages">
          <button
            type="button"
            className="adm-btn adm-btn-ghost"
            disabled={busy || data.page <= 1}
            onClick={() => go({ ...query, page: data.page - 1 }, "push")}
          >
            Previous
          </button>
          <span>Page {data.page} of {data.pageCount}</span>
          <button
            type="button"
            className="adm-btn adm-btn-ghost"
            disabled={busy || data.page >= data.pageCount}
            onClick={() => go({ ...query, page: data.page + 1 }, "push")}
          >
            Next
          </button>
        </nav>
      ) : null}
    </>
  );
}

/**
 * Change 003: one order's full view, used both on its own page (`/admin/orders/<id>`) and opened in place in
 * the orders list (`embedded`). The action handlers and confirm dialogs are shared; embedded mode reports
 * `busy`, hands the reloaded order to the list after every action (success or failure) and adds a Close button.
 */
function OrderDetail({
  id,
  timezone,
  embedded,
  onChanged,
  onBusyChange,
  onClose,
}: {
  id: string;
  timezone: string;
  embedded: boolean;
  onChanged?: (order: Record<string, unknown>) => void;
  onBusyChange?: (busy: boolean) => void;
  onClose?: () => void;
}) {
  const [order, setOrder] = useState<Record<string, unknown> | null>(null);
  const [flash, setFlash] = useFlash();
  const [confirm, setConfirm] = useState<{ title: string; body: string; run: () => Promise<void> } | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async (): Promise<Record<string, unknown> | null> => {
    try {
      const fresh = await adminApi<Record<string, unknown>>(`/api/internal/admin/orders/${id}`);
      setOrder(fresh);
      return fresh;
    } catch (e: unknown) {
      setFlash({ kind: "err", text: e instanceof Error ? e.message : "Failed" });
      return null;
    }
  }, [id, setFlash]);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    onBusyChange?.(busy);
  }, [busy, onBusyChange]);
  if (!order) return <AdminViewSkeleton />;
  const remaining = Number(order.remainingRefundableCents);
  const phone = String(order.customerPhone ?? "");
  const email = String(order.customerEmail ?? "");
  return (
    <>
      {embedded ? null : (
        <div className="adm-top">
          <h2>
            Order <span className="chip" style={{ verticalAlign: "middle" }}>{String(order.orderNumber ?? id.slice(0, 8))}</span>
          </h2>
          <StatusBadge status={String(order.status)} />
        </div>
      )}
      <FlashBar flash={flash} />
      {confirm ? (
        <ConfirmDialog
          title={confirm.title}
          body={confirm.body}
          busy={busy}
          onCancel={() => setConfirm(null)}
          onConfirm={async () => {
            setBusy(true);
            try {
              await confirm.run();
              setConfirm(null);
              setFlash({ kind: "ok", text: "Done. Reloaded." });
            } catch (e) {
              setFlash({ kind: "err", text: e instanceof Error ? e.message : "Failed" });
            } finally {
              // Reload on success and on failure alike: an unconfirmed refund still reserves money,
              // and the list row must show the new remaining amount.
              const fresh = await load();
              if (fresh) onChanged?.(fresh);
              setBusy(false);
            }
          }}
        />
      ) : null}
      <div className="adm-cards">
        <div className="adm-card">
          <h2>Customer</h2>
          <p>{String(order.customerFirstName)} {String(order.customerLastName)}</p>
          <p>{phone ? <a className="adm-link" href={`tel:${phone}`}>{phone}</a> : "—"}</p>
          <p className="adm-wrap-anywhere">{email ? <a className="adm-link" href={`mailto:${email}`}>{email}</a> : "—"}</p>
        </div>
        <div className="adm-card">
          <h2>Money</h2>
          <p>Subtotal {money(Number(order.subtotalCents))}</p>
          <p>Tax {money(Number(order.taxCents))} ({Number(order.taxRateBps)} bps)</p>
          <p>Tip {money(Number(order.tipCents))}</p>
          <p><strong>Total {money(Number(order.totalCents))}</strong></p>
          {/* NMI sales record the brand but usually no last four: show whatever is known. */}
          {order.cardBrand || order.cardLast4 ? (
            <p>
              Card{order.cardBrand ? ` ${String(order.cardBrand)}` : ""}
              {order.cardLast4 ? ` •••• ${String(order.cardLast4)}` : ""}
            </p>
          ) : null}
          <p>Refunded {money(Number(order.refundedCents))} · remaining {money(remaining)}</p>
          {Number(order.reservedRefundCents ?? 0) > 0 ? (
            <p className="adm-muted">
              {money(Number(order.reservedRefundCents))} awaiting gateway confirmation and not refundable again.
            </p>
          ) : null}
        </div>
        <div className="adm-card">
          <h2>Status</h2>
          <p>{String(order.status)} / {String(order.paymentStatus)}</p>
          <p>Paid {order.paidAtLocal ? String(order.paidAtLocal) : "—"}</p>
          <p>Payment {String(order.processorPaymentIdRedacted || "—")}</p>
        </div>
      </div>
      <div className="adm-toolbar">
        <button
          type="button"
          className="adm-btn adm-btn-danger"
          disabled={remaining <= 0}
          onClick={() =>
            setConfirm({
              title: "Full refund",
              body: `Refund ${money(remaining)} now? This talks to the payment gateway. The order will show pending until the refund is confirmed.`,
              run: () =>
                adminApi(`/api/internal/admin/orders/${id}/refund`, {
                  method: "POST",
                  body: JSON.stringify({ amountCents: "full", confirmed: true, clientIdempotencyKey: crypto.randomUUID() }),
                }),
            })
          }
        >
          Full refund {money(remaining)}
        </button>
        <button
          type="button"
          className="adm-btn adm-btn-warn"
          disabled={remaining <= 0}
          onClick={() => {
            const raw = window.prompt("Partial refund amount in dollars (e.g. 5.00)");
            if (!raw) return;
            setConfirm({
              title: "Partial refund",
              body: `Refund $${raw}? Remaining refundable is ${money(remaining)}.`,
              run: () =>
                adminApi(`/api/internal/admin/orders/${id}/refund`, {
                  method: "POST",
                  body: JSON.stringify({
                    price: raw,
                    confirmed: true,
                    clientIdempotencyKey: crypto.randomUUID(),
                  }),
                }),
            });
          }}
        >
          Partial refund
        </button>
        <button
          type="button"
          className="adm-btn adm-btn-ghost"
          onClick={() =>
            setConfirm({
              title: "Cancel order",
              body: "Unpaid orders cancel directly. Paid orders are a full refund plus cancellation.",
              run: () =>
                adminApi(`/api/internal/admin/orders/${id}/cancel`, {
                  method: "POST",
                  body: JSON.stringify({ confirmed: true, clientIdempotencyKey: crypto.randomUUID() }),
                }),
            })
          }
        >
          Cancel
        </button>
        {/* One slip per order, so one reprint button. */}
        <button
          type="button"
          className="adm-btn"
          onClick={() =>
            setConfirm({
              title: "Reprint receipt",
              body: "This re-queues the stored receipt with a reprint marker. Staff may cook it twice if they miss the marker.",
              run: () =>
                adminApi(`/api/internal/admin/orders/${id}/reprint`, {
                  method: "POST",
                  body: JSON.stringify({ target: "KITCHEN_TICKET", confirmed: true }),
                }),
            })
          }
        >
          Reprint receipt
        </button>
      </div>
      <h2>Lines</h2>
      <div className="adm-table-wrap">
        <table className="adm-table">
          <thead><tr><th>Qty</th><th>Item</th><th>Mods</th><th>Line</th></tr></thead>
          <tbody>
            {((order.lines as Array<Record<string, unknown>>) ?? []).map((line) => (
              <tr key={String(line.id)}>
                <td>{String(line.quantity)}</td>
                <td>{String(line.itemName)}{line.customerNote ? ` — ${String(line.customerNote)}` : ""}</td>
                <td>
                  {Array.isArray(line.selectedModifiers)
                    ? (line.selectedModifiers as Array<{ optionName?: string }>).map((m) => m.optionName).join(", ")
                    : ""}
                </td>
                <td className="adm-money">{money(Number(line.lineTotalCents))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {/* SPRINT-18.3: what the gateway said about every sale attempt, so a decline can be
          diagnosed here without the gateway portal. "Declined" is about the card; anything
          else is an incident on our side, the gateway's, or the network's. */}
      <h2>Payment attempts</h2>
      <div className="adm-table-wrap">
        <table className="adm-table">
          <thead>
            <tr>
              <th>When</th><th>Method</th><th>Result</th><th>Reason</th><th>Gateway code</th><th>Gateway text</th>
              <th>AVS</th><th>CVV</th><th>Auth</th><th>Transaction</th><th>Amount</th>
            </tr>
          </thead>
          <tbody>
            {((order.paymentAttempts as Array<Record<string, unknown>>) ?? []).map((a) => (
              <tr key={String(a.id)}>
                <td>{String(a.createdAtLocal)}</td>
                {/* SPRINT-19: payment method and card brand, beside the AVS and CVV codes. */}
                <td>
                  {paymentMethodLabel(a.paymentMethod)}
                  {a.cardBrand ? ` · ${String(a.cardBrand)}` : ""}
                </td>
                <td>{String(a.classification)}</td>
                <td>{String(a.internalReason)}</td>
                <td>
                  {a.gatewayResponseCode ? String(a.gatewayResponseCode) : "—"}
                  {a.httpStatus ? ` (HTTP ${String(a.httpStatus)})` : ""}
                </td>
                <td>{a.gatewayResponseText ? String(a.gatewayResponseText) : "—"}</td>
                <td>{a.avsResponse ? String(a.avsResponse) : "—"}</td>
                <td>{a.cvvResponse ? String(a.cvvResponse) : "—"}</td>
                <td>{a.authCode ? String(a.authCode) : "—"}</td>
                <td>{a.gatewayTransactionIdRedacted ? String(a.gatewayTransactionIdRedacted) : "—"}</td>
                <td className="adm-money">{money(Number(a.amountCents))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h2>Print jobs</h2>
      <ul>
        {((order.printJobs as Array<Record<string, unknown>>) ?? []).map((j) => (
          <li key={String(j.id)}>
            {String(j.target)} · {String(j.status)} {j.isReprint ? "(reprint)" : ""} · sent {j.sentAt ? formatStoreDateTime(String(j.sentAt), timezone) : "—"} · ack {j.acknowledgedAt ? formatStoreDateTime(String(j.acknowledgedAt), timezone) : "—"}
          </li>
        ))}
      </ul>
      <h2>Notification jobs</h2>
      <ul>
        {((order.notifyJobs as Array<Record<string, unknown>>) ?? []).map((j) => (
          <li key={String(j.id)}>{String(j.type)} · {String(j.status)} {j.lastError ? `— ${String(j.lastError)}` : ""}</li>
        ))}
      </ul>
      <h2>Refunds</h2>
      <ul>
        {((order.refunds as Array<Record<string, unknown>>) ?? []).map((r) => (
          <li key={String(r.id)}>
            {money(Number(r.amountCents))} · {String(r.status)} · {String((r.actedBy as { displayName?: string } | null)?.displayName ?? "unattributed")} · {String(r.createdAtLocal)}
          </li>
        ))}
      </ul>
      <h2>Status history</h2>
      <ul>
        {((order.statusEvents as Array<Record<string, unknown>>) ?? []).map((e) => (
          <li key={String(e.id)}>
            {String(e.fromStatus)} → {String(e.toStatus)} · {String(e.source)}
            {e.source === "ADMIN_CORRECTION" ? ` · ${String(e.reason ?? "")}` : ""} · {(e.user as { displayName?: string } | null)?.displayName ?? "automatic"} · {String(e.createdAtLocal)}
          </li>
        ))}
      </ul>
      <h2>Manual status correction</h2>
      <AdminForm
        title="Manual status correction"
        label="Correct status"
        onSubmit={async (formEl) => {
          
          const form = new FormData(formEl);
          const to = String(form.get("to"));
          const reason = String(form.get("reason"));
          setConfirm({
            title: "Correct status",
            body: `Move this order to ${to}? This is logged as a manager correction, not a kitchen tap.`,
            run: () =>
              adminApi(`/api/internal/admin/orders/${id}/status`, {
                method: "POST",
                body: JSON.stringify({ to, reason, confirmed: true }),
              }),
          });
        }}
      >
        <label className="adm-field">
          New status
          <select name="to" defaultValue={String(order.status)}>
            {["PAID", "PRINTED", "IN_PROGRESS", "READY", "PICKED_UP", "CANCELLED", "REFUNDED"].map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </label>
        <label className="adm-field adm-form-wide">Reason<input name="reason" required minLength={3} /></label>
      </AdminForm>
      {embedded ? (
        <div className="adm-ol-close">
          <button type="button" className="adm-btn adm-btn-ghost" disabled={busy} onClick={onClose}>
            Close
          </button>
        </div>
      ) : null}
    </>
  );
}

function ReportsView({ timezone }: { timezone: string }) {
  // "Today" is the store's day: an admin in another timezone (or the UTC clock) must not roll
  // the range over before the store has. Keyed on timezone so it resets once the store loads.
  const [from, setFrom] = useState(() => storeTodayIso(timezone));
  const [to, setTo] = useState(() => storeTodayIso(timezone));
  const [report, setReport] = useState<Record<string, unknown> | null>(null);
  const [findings, setFindings] = useState<Array<Record<string, unknown>>>([]);
  const [flash, setFlash] = useFlash();
  const load = async () => {
    try {
      const r = await adminApi<Record<string, unknown>>(`/api/internal/admin/reports?from=${from}&to=${to}`);
      setReport(r);
      const rec = await adminApi<{ findings: Array<Record<string, unknown>> }>(`/api/internal/admin/reconcile?fromDate=${from}&toDate=${to}`);
      setFindings(rec.findings);
    } catch (e) {
      setFlash({ kind: "err", text: e instanceof Error ? e.message : "Failed" });
    }
  };
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- initial
  }, []);
  const totals = report?.totals as Record<string, number> | undefined;
  return (
    <>
      <h1 className="adm-h1">Reports</h1>
      <p className="adm-lead">
        Figures are the cents stored on each order; tax is never recalculated. Gross is food plus
        tax and Net is gross less tax, so tips &mdash; which belong to staff, not the store &mdash;
        and refunds are reported on their own and never move either figure. Dates are store days
        in {timezone}.
      </p>
      <FlashBar flash={flash} />
      {/* Change 004: always the last 7 store days, independent of the From/To report below. */}
      <section className="adm-chart-section" aria-labelledby="last-7-days">
        <h2 id="last-7-days">Last 7 days</h2>
        <p className="adm-muted">Paid orders each day, in {timezone}.</p>
        <OrdersPerDayChart timezone={timezone} />
      </section>
      <div className="adm-toolbar">
        <label className="adm-field">From<input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="adm-field">To<input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
        <button type="button" className="adm-btn" onClick={() => void load()}>Run</button>
        <a className="adm-btn adm-btn-ghost" href={`/api/internal/admin/reports/export?from=${from}&to=${to}`}>Export CSV</a>
      </div>
      {totals ? (
        /* Each tile states its own definition, because "gross" and "net" mean different things
           in different shops and the difference here is exactly one line of tax. */
        <div className="adm-cards">
          <div className="adm-card"><h2>Orders</h2><div className="adm-stat">{totals.orderCount ?? 0}</div><p className="adm-muted">paid in range</p></div>
          <div className="adm-card"><h2>Gross</h2><div className="adm-stat adm-money">{money(Number(totals.grossSalesCents ?? 0))}</div><p className="adm-muted">food + tax</p></div>
          <div className="adm-card"><h2>Tax</h2><div className="adm-stat adm-money">{money(Number(totals.taxCollectedCents ?? 0))}</div><p className="adm-muted">collected</p></div>
          <div className="adm-card"><h2>Tips</h2><div className="adm-stat adm-money">{money(Number(totals.tipsCollectedCents ?? 0))}</div><p className="adm-muted">to staff, not sales</p></div>
          <div className="adm-card"><h2>Refunds</h2><div className="adm-stat adm-money">{money(Number(totals.refundsIssuedCents ?? 0))}</div><p className="adm-muted">issued</p></div>
          <div className="adm-card"><h2>Net</h2><div className="adm-stat adm-money">{money(Number(totals.netCents ?? 0))}</div><p className="adm-muted">gross &minus; tax</p></div>
        </div>
      ) : null}
      <h2>By item</h2>
      <div className="adm-table-wrap">
        <table className="adm-table">
          <thead><tr><th>Item</th><th>Qty</th><th>Line total</th></tr></thead>
          <tbody>
            {((report?.items as Array<Record<string, unknown>>) ?? []).map((i) => (
              <tr key={String(i.itemName)}>
                <td>{String(i.itemName)}</td>
                <td>{String(i.quantity)}</td>
                <td className="adm-money">{money(Number(i.lineTotalCents))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h2>Reconciliation (read-only)</h2>
      {findings.length === 0 ? <p className="adm-muted">No findings in this range.</p> : (
        <ul>
          {findings.map((f, i) => (
            <li key={i}>{String(f.kind)} — {String(f.detail)}</li>
          ))}
        </ul>
      )}
    </>
  );
}

function JobsView() {
  const [data, setData] = useState<Record<string, unknown> | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [inspect, setInspect] = useState<Record<string, unknown> | null>(null);
  const [flash, setFlash] = useFlash();
  const load = () => {
    adminApi<Record<string, unknown>>("/api/internal/admin/jobs")
      .then(setData)
      .catch((e: unknown) => setFlash({ kind: "err", text: e instanceof Error ? e.message : "Failed" }))
      .finally(() => setLoaded(true));
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- load on mount
  useEffect(load, []);

  const dead = (data?.deadJobs as Array<Record<string, unknown>>) ?? [];
  // §12: skeleton on the first load only.
  if (!loaded) return <AdminDashboardSkeleton />;

  return (
    <>
      <h1 className="adm-h1">Jobs & print</h1>
      <FlashBar flash={flash} />
      {data && Number((data as { deadCount?: number }).deadCount) > 0 ? (
        <div className="adm-card adm-dead"><h2>Dead jobs</h2><div className="adm-stat">{String((data as { deadCount: number }).deadCount)}</div></div>
      ) : null}
      <div className="adm-table-wrap">
        <table className="adm-table">
          <thead><tr><th>Type</th><th>Status</th><th>Error</th><th></th></tr></thead>
          <tbody>
            {dead.map((j) => (
              <tr key={String(j.id)}>
                <td>{String(j.type)}</td>
                <td>{String(j.status)}</td>
                <td>{String(j.lastError ?? "")}</td>
                <td>
                  <button
                    type="button"
                    className="adm-btn"
                    onClick={async () => {
                      await adminApi(`/api/internal/admin/jobs/${j.id}`, { method: "POST", body: JSON.stringify({ action: "retry" }) });
                      load();
                    }}
                  >
                    Retry
                  </button>
                  <button
                    type="button"
                    className="adm-btn adm-btn-ghost"
                    onClick={async () => {
                      const job = await adminApi<Record<string, unknown>>(`/api/internal/admin/jobs/${j.id}`);
                      setInspect(job);
                    }}
                  >
                    Inspect
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="adm-toolbar">
        <button
          type="button"
          className="adm-btn adm-btn-warn"
          onClick={async () => {
            const type = window.prompt("Job type to bulk-retry (e.g. EMAIL_ORDER_RECEIPT)");
            if (!type) return;
            await adminApi(`/api/internal/admin/jobs`, { method: "POST", body: JSON.stringify({ action: "retryType", type }) });
            load();
          }}
        >
          Bulk retry type
        </button>
      </div>
      {inspect ? (
        <pre className="adm-card" style={{ overflow: "auto" }}>{JSON.stringify(inspect, null, 2)}</pre>
      ) : null}
    </>
  );
}

function StaffView() {
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [loaded, setLoaded] = useState(false);
  const [audit, setAudit] = useState<Array<Record<string, unknown>>>([]);
  const [pinOnce, setPinOnce] = useState<string | null>(null);
  const [flash, setFlash] = useFlash();
  const load = () => {
    adminApi<Array<Record<string, unknown>>>("/api/internal/admin/staff")
      .then(setRows)
      .catch((e: unknown) => setFlash({ kind: "err", text: e instanceof Error ? e.message : "Failed" }))
      .finally(() => setLoaded(true));
    adminApi<Array<Record<string, unknown>>>("/api/internal/admin/audit").then(setAudit).catch(() => undefined);
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- load on mount
  useEffect(load, []);

  // §12: skeleton on the first load only.
  if (!loaded) return <AdminTableSkeleton rows={6} cols={5} />;

  return (
    <>
      <h1 className="adm-h1">Staff</h1>
      <p className="adm-lead">Owner only. PINs are shown once. Deactivate test accounts rather than deleting them.</p>
      <FlashBar flash={flash} />
      {pinOnce ? <div className="adm-ok">New PIN (write it down, it will not be shown again): <strong>{pinOnce}</strong></div> : null}
      <AdminForm
        title="New account"
        label="Create account"
        onSubmit={async (formEl) => {
          
          const form = new FormData(formEl);
          try {
            const created = await adminApi<{ user: { displayName: string }; pinOnce: string | null }>("/api/internal/admin/staff", {
              method: "POST",
              body: JSON.stringify({
                email: form.get("email"),
                displayName: form.get("displayName"),
                role: form.get("role"),
                password: form.get("password"),
                pin: form.get("pin") || undefined,
              }),
            });
            setPinOnce(created.pinOnce);
            setFlash({ kind: "ok", text: `Created ${created.user.displayName}.` });
            formEl.reset();
            load();
          } catch (err) {
            setFlash({ kind: "err", text: err instanceof Error ? err.message : "Not saved." });
          }
        }}
      >
        <label className="adm-field">Email<input name="email" type="email" required /></label>
        <label className="adm-field">Name<input name="displayName" required /></label>
        <label className="adm-field">
          Role
          <select name="role">
            <option>STAFF</option>
            <option>MANAGER</option>
            <option>OWNER</option>
          </select>
        </label>
        {/* minLength mirrors PASSWORD_MIN_LENGTH in packages/db/src/password.ts */}
        <label className="adm-field">Password<input name="password" type="password" required minLength={8} /></label>
        <label className="adm-field">PIN (optional)<input name="pin" pattern="[0-9]{4,8}" /></label>
      </AdminForm>
      <div className="adm-table-wrap">
        <table className="adm-table">
          <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Active</th><th></th></tr></thead>
          <tbody>
            {rows.map((u) => (
              <tr key={String(u.id)}>
                <td>{String(u.displayName)}</td>
                <td>{String(u.email)}</td>
                <td>{String(u.role)}</td>
                <td>{u.isActive ? "yes" : "no"}</td>
                <td>
                  <button
                    type="button"
                    className="adm-btn adm-btn-ghost"
                    onClick={async () => {
                      await adminApi(`/api/internal/admin/staff/${u.id}`, {
                        method: "PATCH",
                        body: JSON.stringify({ isActive: !u.isActive }),
                      });
                      load();
                    }}
                  >
                    {u.isActive ? "Deactivate" : "Reactivate"}
                  </button>
                  <button
                    type="button"
                    className="adm-btn adm-btn-danger"
                    onClick={async () => {
                      await adminApi(`/api/internal/admin/staff/${u.id}/sessions`, { method: "DELETE" });
                      setFlash({ kind: "ok", text: `Revoked sessions for ${String(u.displayName)}.` });
                    }}
                  >
                    Revoke sessions
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h2>Audit</h2>
      <ul>
        {audit.slice(0, 40).map((a) => (
          <li key={String(a.id)}>
            {String(a.createdAt)} · {(a.user as { displayName?: string } | null)?.displayName ?? "system"} · {String(a.action)} — {String(a.summary)}
          </li>
        ))}
      </ul>
    </>
  );
}
