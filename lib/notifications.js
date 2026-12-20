// Notification Center core: sample inbox, preferences, and a delivery-decision
// engine (channels + digest frequency + quiet hours). Fictional data only.
"use strict";

const CATEGORIES = ["Billing", "Claims", "Policy", "Benefits", "Security", "Appointments"];
const PRIORITIES = ["Low", "Normal", "High", "Urgent"];
const CHANNELS = ["inApp", "email", "sms", "push"];
const CHANNEL_LABELS = { inApp: "In-app", email: "Email", sms: "Text message", push: "Push" };
const FREQUENCIES = ["instant", "daily", "weekly", "off"];
const STATUSES = ["all", "unread", "read", "archived"];
const SORTS = ["newest", "oldest", "priority"];

const seed = () => [
  ["N-1001","Billing","High","Premium payment due in 3 days","Your sample monthly premium is due soon. Review the amount and due date.","2026-12-19T14:00:00Z",false,"View bill"],
  ["N-1002","Claims","Normal","Claim documents received","We received the sample documents for your claim and added them to the review queue.","2026-12-19T11:30:00Z",false,"View claim"],
  ["N-1003","Security","Urgent","New sign-in to your account","A sample sign-in was recorded. If this was not you, secure your account.","2026-12-19T09:15:00Z",false,"Review activity"],
  ["N-1004","Policy","Normal","Policy document updated","A new sample endorsement document is available in your document library.","2026-12-18T16:45:00Z",true,"Open document"],
  ["N-1005","Benefits","Low","Open enrollment reminder","Sample benefits enrollment closes at the end of the month.","2026-12-18T13:00:00Z",false,"Review benefits"],
  ["N-1006","Appointments","Normal","Advisor meeting tomorrow","Your sample advisor appointment is scheduled for tomorrow morning.","2026-12-18T10:20:00Z",true,"View appointment"],
  ["N-1007","Billing","Normal","Payment method expiring","The sample card on file expires next month. Update it to avoid a missed payment.","2026-12-17T15:40:00Z",false,"Update payment"],
  ["N-1008","Claims","High","Additional information needed","Your sample claim needs one more document before review can continue.","2026-12-17T12:05:00Z",false,"Upload document"],
  ["N-1009","Policy","Low","Annual policy review","It is a good time for a sample annual review of your coverage and beneficiaries.","2026-12-16T17:25:00Z",true,"Start review"],
  ["N-1010","Benefits","Normal","Retirement contribution changed","Your sample retirement contribution rate was updated successfully.","2026-12-16T09:50:00Z",true,"View benefits"],
  ["N-1011","Security","Normal","Password changed","Your sample account password was changed. No action is needed if this was you.","2026-12-15T18:10:00Z",true,"View security"],
  ["N-1012","Appointments","Low","Appointment confirmed","Your sample advisor appointment is confirmed. A reminder will arrive beforehand.","2026-12-15T14:35:00Z",false,"View appointment"],
  ["N-1013","Billing","Low","Statement available","Your sample monthly statement is ready to view or download.","2026-12-14T11:00:00Z",true,"View statement"],
  ["N-1014","Claims","Normal","Claim status updated","Your sample claim moved from intake to review.","2026-12-14T08:45:00Z",false,"View claim"],
  ["N-1015","Policy","High","Beneficiary confirmation needed","Please confirm the sample beneficiary details on your policy.","2026-12-13T16:15:00Z",false,"Confirm details"],
  ["N-1016","Benefits","Low","Wellness program update","New sample wellness resources are available in your benefits portal.","2026-12-12T13:30:00Z",true,"Explore resources"],
  ["N-1017","Security","High","Multi-factor authentication reminder","Turn on sample multi-factor authentication to add another layer of protection.","2026-12-11T10:00:00Z",false,"Set up MFA"],
  ["N-1018","Appointments","Normal","Reschedule available","An earlier sample advisor appointment slot has opened up.","2026-12-10T09:20:00Z",true,"See times"],
].map(([id, category, priority, title, body, createdAt, read, actionLabel]) =>
  ({ id, category, priority, title, body, createdAt, read, archived: false, actionLabel }));

const defaultPreferences = () => ({
  quietHours: { enabled: true, start: "22:00", end: "07:00" },
  categories: Object.fromEntries(CATEGORIES.map((c) => [c, {
    frequency: c === "Benefits" ? "weekly" : "instant",
    channels: { inApp: true, email: c !== "Appointments", sms: c === "Security" || c === "Billing", push: true },
  }])),
});

let notifications = seed();
let preferences = defaultPreferences();
let nextId = 1019;
const resetState = () => { notifications = seed(); preferences = defaultPreferences(); nextId = 1019; };
const clone = (v) => JSON.parse(JSON.stringify(v));

const timeToMinutes = (t) => {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(t || "");
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};
// Quiet hours may wrap past midnight (22:00 -> 07:00).
function isQuietTime(time, quiet) {
  if (!quiet || !quiet.enabled) return false;
  const t = timeToMinutes(time), s = timeToMinutes(quiet.start), e = timeToMinutes(quiet.end);
  if (t === null || s === null || e === null || s === e) return false;
  return s < e ? (t >= s && t < e) : (t >= s || t < e);
}

// The heart of the project: decide what happens to one incoming notification.
// Order: opt-out -> channels -> quiet hours -> digest -> deliver now.
function evaluateDelivery(input, prefs = preferences, time = "12:00") {
  const errors = {};
  if (!CATEGORIES.includes(input.category)) errors.category = `Category must be one of: ${CATEGORIES.join(", ")}.`;
  if (!PRIORITIES.includes(input.priority)) errors.priority = `Priority must be one of: ${PRIORITIES.join(", ")}.`;
  if (timeToMinutes(time) === null) errors.time = "Time must be HH:MM (24-hour).";
  if (Object.keys(errors).length) return { ok: false, errors };

  const pref = prefs.categories[input.category];
  const safetyOverride = input.category === "Security" && input.priority === "Urgent";
  if (pref.frequency === "off" && !safetyOverride)
    return { ok: true, decision: "suppressed", channels: [], reason: `${input.category} notifications are turned off.` };
  if (pref.frequency === "off" && safetyOverride)
    return { ok: true, decision: "deliver-now", channels: ["inApp"], reason: "Urgent security alerts always appear in-app, even when the category is off." };

  const channels = CHANNELS.filter((c) => pref.channels[c]);
  if (!channels.length)
    return { ok: true, decision: "suppressed", channels: [], reason: `No delivery channel is enabled for ${input.category}.` };

  if (isQuietTime(time, prefs.quietHours) && input.priority !== "Urgent")
    return { ok: true, decision: "held-quiet-hours", channels, deliverAt: prefs.quietHours.end,
             reason: `Quiet hours (${prefs.quietHours.start}–${prefs.quietHours.end}) hold non-urgent alerts until ${prefs.quietHours.end}.` };

  if ((pref.frequency === "daily" || pref.frequency === "weekly") &&
      (input.priority === "Low" || input.priority === "Normal"))
    return { ok: true, decision: "digest", channels, frequency: pref.frequency,
             reason: `${input.category} is set to a ${pref.frequency} digest, and ${input.priority} priority waits for it.` };

  return { ok: true, decision: "deliver-now", channels,
           reason: input.priority === "Urgent" && isQuietTime(time, prefs.quietHours)
             ? "Urgent alerts bypass quiet hours."
             : `${input.category} is set to instant delivery.` };
}

function validatePreferences(patch) {
  const errors = {};
  if (!patch || typeof patch !== "object") return { preferences: "Preferences must be an object." };
  const q = patch.quietHours;
  if (q !== undefined) {
    if (typeof q.enabled !== "boolean") errors["quietHours.enabled"] = "Enabled must be true or false.";
    if (timeToMinutes(q.start) === null) errors["quietHours.start"] = "Start must be HH:MM (24-hour).";
    if (timeToMinutes(q.end) === null) errors["quietHours.end"] = "End must be HH:MM (24-hour).";
    if (!errors["quietHours.start"] && !errors["quietHours.end"] && q.enabled && q.start === q.end)
      errors["quietHours.end"] = "Quiet hours start and end cannot be the same time.";
  }
  for (const [cat, pref] of Object.entries(patch.categories || {})) {
    if (!CATEGORIES.includes(cat)) { errors[`categories.${cat}`] = "Unknown category."; continue; }
    if (pref.frequency !== undefined && !FREQUENCIES.includes(pref.frequency))
      errors[`categories.${cat}.frequency`] = `Frequency must be one of: ${FREQUENCIES.join(", ")}.`;
    for (const [ch, v] of Object.entries(pref.channels || {})) {
      if (!CHANNELS.includes(ch)) errors[`categories.${cat}.channels.${ch}`] = "Unknown channel.";
      else if (typeof v !== "boolean") errors[`categories.${cat}.channels.${ch}`] = "Channel must be true or false.";
    }
  }
  return errors;
}

function updatePreferences(patch) {
  const errors = validatePreferences(patch);
  if (Object.keys(errors).length) return { ok: false, errors };
  if (patch.quietHours) preferences.quietHours = { ...preferences.quietHours, ...patch.quietHours };
  for (const [cat, pref] of Object.entries(patch.categories || {})) {
    if (pref.frequency) preferences.categories[cat].frequency = pref.frequency;
    if (pref.channels) Object.assign(preferences.categories[cat].channels, pref.channels);
  }
  return { ok: true, preferences: clone(preferences) };
}

const counts = () => ({
  total: notifications.filter((n) => !n.archived).length,
  unread: notifications.filter((n) => !n.archived && !n.read).length,
  archived: notifications.filter((n) => n.archived).length,
  unreadByCategory: Object.fromEntries(CATEGORIES.map((c) =>
    [c, notifications.filter((n) => n.category === c && !n.archived && !n.read).length])),
});

function listNotifications(query = {}) {
  const errors = {};
  const { category = "all", status = "all", priority = "all", q = "", sort = "newest" } = query;
  if (category !== "all" && !CATEGORIES.includes(category)) errors.category = "Unknown category.";
  if (!STATUSES.includes(status)) errors.status = `Status must be one of: ${STATUSES.join(", ")}.`;
  if (priority !== "all" && !PRIORITIES.includes(priority)) errors.priority = "Unknown priority.";
  if (!SORTS.includes(sort)) errors.sort = `Sort must be one of: ${SORTS.join(", ")}.`;
  if (Object.keys(errors).length) return { ok: false, errors };

  const needle = String(q).trim().toLowerCase();
  let rows = notifications.filter((n) =>
    (status === "archived" ? n.archived : !n.archived) &&
    (status !== "unread" || !n.read) && (status !== "read" || n.read) &&
    (category === "all" || n.category === category) &&
    (priority === "all" || n.priority === priority) &&
    (!needle || `${n.title} ${n.body} ${n.id}`.toLowerCase().includes(needle)));
  const rank = (n) => PRIORITIES.indexOf(n.priority);
  rows = [...rows].sort((a, b) =>
    sort === "oldest" ? a.createdAt.localeCompare(b.createdAt)
    : sort === "priority" ? rank(b) - rank(a) || b.createdAt.localeCompare(a.createdAt)
    : b.createdAt.localeCompare(a.createdAt));
  return { ok: true, total: rows.length, counts: counts(), results: clone(rows) };
}

const find = (id) => notifications.find((n) => n.id === id);
function setRead(id, read = true) {
  const n = find(id);
  if (!n) return { ok: false, error: "Notification not found." };
  n.read = Boolean(read);
  return { ok: true, notification: clone(n), counts: counts() };
}
function markAllRead(category = "all") {
  if (category !== "all" && !CATEGORIES.includes(category))
    return { ok: false, errors: { category: "Unknown category." } };
  let changed = 0;
  for (const n of notifications)
    if (!n.archived && !n.read && (category === "all" || n.category === category)) { n.read = true; changed++; }
  return { ok: true, changed, counts: counts() };
}
function setArchived(id, archived = true) {
  const n = find(id);
  if (!n) return { ok: false, error: "Notification not found." };
  n.archived = Boolean(archived);
  if (n.archived) n.read = true; // archiving implies seen; keeps the unread badge honest
  return { ok: true, notification: clone(n), counts: counts() };
}

// Simulate an incoming alert: run the delivery engine, store it unless suppressed.
function simulate(input = {}) {
  const errors = {};
  if (!String(input.title || "").trim()) errors.title = "Title is required.";
  if (!String(input.body || "").trim()) errors.body = "Body is required.";
  const delivery = evaluateDelivery(input, preferences, input.time || "12:00");
  if (!delivery.ok) Object.assign(errors, delivery.errors);
  if (Object.keys(errors).length) return { ok: false, errors };
  if (delivery.decision === "suppressed") return { ok: true, delivery, notification: null, counts: counts() };
  const n = { id: `N-${nextId++}`, category: input.category, priority: input.priority,
    title: String(input.title).trim(), body: String(input.body).trim(),
    createdAt: new Date().toISOString(), read: false, archived: false, actionLabel: "View details" };
  notifications.unshift(n);
  return { ok: true, delivery, notification: clone(n), counts: counts() };
}

// What the next digest would contain: unread items in digest-frequency categories.
function digestPreview() {
  const groups = CATEGORIES
    .filter((c) => ["daily", "weekly"].includes(preferences.categories[c].frequency))
    .map((c) => ({ category: c, frequency: preferences.categories[c].frequency,
      items: clone(notifications.filter((n) => n.category === c && !n.archived && !n.read)) }))
    .filter((g) => g.items.length);
  return { ok: true, groups, total: groups.reduce((s, g) => s + g.items.length, 0) };
}

module.exports = { CATEGORIES, PRIORITIES, CHANNELS, CHANNEL_LABELS, FREQUENCIES, STATUSES, SORTS,
  resetState, isQuietTime, evaluateDelivery, validatePreferences, updatePreferences,
  getPreferences: () => clone(preferences), listNotifications, setRead, markAllRead,
  setArchived, simulate, digestPreview, counts };
