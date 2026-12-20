import React, { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import {
  fetchNotifications, markAllRead, selectUnread, setCategory, setRead, setStatus,
} from "../store/notificationsSlice";
import type { StatusFilter } from "../types";

const CATEGORIES = ["Billing", "Claims", "Policy", "Benefits", "Security", "Appointments"];

// Accessible inbox: labelled filters, unread state as text (never color-only),
// live-region summary, and descriptive button labels for every action.
export default function NotificationCenter() {
  const dispatch = useDispatch<any>();
  const { items, counts, category, status, loading, error } =
    useSelector((s: any) => s.notifications);
  const unread = useSelector(selectUnread);

  useEffect(() => { dispatch(fetchNotifications()); }, [dispatch, category, status]);

  return (
    <section aria-labelledby="nc-heading">
      <h1 id="nc-heading">
        Notification Center{" "}
        <span aria-label={`${unread} unread notifications`}>({unread} unread)</span>
      </h1>
      <div>
        <label htmlFor="nc-category">Category</label>
        <select id="nc-category" value={category}
          onChange={(e) => dispatch(setCategory(e.target.value))}>
          <option value="all">All categories</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c} ({counts?.unreadByCategory[c] ?? 0} unread)
            </option>
          ))}
        </select>
        <label htmlFor="nc-status">Status</label>
        <select id="nc-status" value={status}
          onChange={(e) => dispatch(setStatus(e.target.value as StatusFilter))}>
          <option value="all">Inbox</option><option value="unread">Unread</option>
          <option value="read">Read</option><option value="archived">Archived</option>
        </select>
        <button type="button" onClick={() => dispatch(markAllRead())}>Mark all read</button>
      </div>
      <p aria-live="polite">
        {loading ? "Loading notifications…"
          : error ?? `${items.length} shown · ${unread} unread · ${counts?.archived ?? 0} archived`}
      </p>
      <ul>
        {items.map((n: any) => (
          <li key={n.id} className={n.read ? undefined : "unread"}>
            <span>{n.category}</span> <span>{n.priority} priority</span>{" "}
            <span>{n.archived ? "Archived" : n.read ? "Read" : "Unread"}</span>
            <h2>{n.title}</h2><p>{n.body}</p>
            <button type="button" aria-label={`Mark “${n.title}” as ${n.read ? "unread" : "read"}`}
              onClick={() => dispatch(setRead({ id: n.id, read: !n.read }))}>
              {n.read ? "Mark unread" : "Mark read"}
            </button>
          </li>
        ))}
      </ul>
      {!loading && items.length === 0 && <p>No notifications match these filters.</p>}
    </section>
  );
}
