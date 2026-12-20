import { createAsyncThunk, createSlice, PayloadAction } from "@reduxjs/toolkit";
import type { Counts, NotificationItem, Preferences, StatusFilter } from "../types";

// Redux owns inbox + preference state so the header badge, inbox list and
// settings screen can never disagree about the unread count.
interface State {
  items: NotificationItem[]; counts: Counts | null; preferences: Preferences | null;
  category: string; status: StatusFilter; loading: boolean; error: string | null;
}
const initialState: State = {
  items: [], counts: null, preferences: null,
  category: "all", status: "all", loading: false, error: null,
};

export const fetchNotifications = createAsyncThunk("notifications/fetch", async (_, { getState }) => {
  const s = (getState() as { notifications: State }).notifications;
  const q = new URLSearchParams({ category: s.category, status: s.status });
  const res = await fetch(`/api/notifications?${q}`);
  if (!res.ok) throw new Error("Could not load notifications.");
  return res.json() as Promise<{ results: NotificationItem[]; counts: Counts }>;
});
export const setRead = createAsyncThunk("notifications/setRead",
  async ({ id, read }: { id: string; read: boolean }) => {
    const res = await fetch(`/api/notifications/${id}/read`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ read }) });
    return res.json() as Promise<{ notification: NotificationItem; counts: Counts }>;
  });
export const markAllRead = createAsyncThunk("notifications/markAllRead", async () => {
  const res = await fetch("/api/notifications/read-all", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
  return res.json() as Promise<{ changed: number; counts: Counts }>;
});

const slice = createSlice({
  name: "notifications", initialState,
  reducers: {
    setCategory(state, a: PayloadAction<string>) { state.category = a.payload; },
    setStatus(state, a: PayloadAction<StatusFilter>) { state.status = a.payload; },
    preferencesLoaded(state, a: PayloadAction<Preferences>) { state.preferences = a.payload; },
  },
  extraReducers: (b) => {
    b.addCase(fetchNotifications.pending, (s) => { s.loading = true; s.error = null; })
     .addCase(fetchNotifications.fulfilled, (s, a) => {
        s.loading = false; s.items = a.payload.results; s.counts = a.payload.counts; })
     .addCase(fetchNotifications.rejected, (s, a) => { s.loading = false; s.error = a.error.message ?? "Error"; })
     .addCase(setRead.fulfilled, (s, a) => {
        const i = s.items.findIndex((n) => n.id === a.payload.notification.id);
        if (i >= 0) s.items[i] = a.payload.notification;
        s.counts = a.payload.counts; })
     .addCase(markAllRead.fulfilled, (s, a) => {
        s.items.forEach((n) => { if (!n.archived) n.read = true; });
        s.counts = a.payload.counts; });
  },
});
export const { setCategory, setStatus, preferencesLoaded } = slice.actions;
export const selectUnread = (s: { notifications: State }) => s.notifications.counts?.unread ?? 0;
export default slice.reducer;
