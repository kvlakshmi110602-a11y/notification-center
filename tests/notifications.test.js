const test = require("node:test");
const assert = require("node:assert/strict");
const n = require("../lib/notifications");
test.beforeEach(() => n.resetState());

test("seed inbox: 18 sample notifications, 10 unread, per-category unread counts", () => {
  const r = n.listNotifications();
  assert.equal(r.ok, true); assert.equal(r.total, 18);
  assert.equal(r.counts.unread, 10); assert.equal(r.counts.archived, 0);
  assert.equal(r.counts.unreadByCategory.Billing, 2);
  assert.equal(r.counts.unreadByCategory.Security, 2);
  assert.equal(r.results[0].id, "N-1001"); // newest first
});

test("filters combine: category + unread + search + priority", () => {
  assert.equal(n.listNotifications({ category: "Claims", status: "unread" }).total, 3);
  assert.equal(n.listNotifications({ q: "beneficiary" }).total, 1);
  assert.equal(n.listNotifications({ priority: "Urgent" }).total, 1);
  assert.equal(n.listNotifications({ status: "read" }).total, 8);
});

test("priority sort puts Urgent first; oldest reverses chronology", () => {
  assert.equal(n.listNotifications({ sort: "priority" }).results[0].priority, "Urgent");
  assert.equal(n.listNotifications({ sort: "oldest" }).results[0].id, "N-1018");
});

test("invalid list query returns per-field errors", () => {
  const r = n.listNotifications({ category: "Nope", status: "x", sort: "y" });
  assert.equal(r.ok, false);
  assert.deepEqual(Object.keys(r.errors).sort(), ["category", "sort", "status"]);
});

test("mark read / unread and mark-all-read (scoped and global)", () => {
  assert.equal(n.setRead("N-1001").counts.unread, 9);
  assert.equal(n.setRead("N-1001", false).counts.unread, 10);
  assert.equal(n.markAllRead("Billing").changed, 2);
  assert.equal(n.markAllRead().counts.unread, 0);
  assert.equal(n.setRead("N-9999").ok, false);
});

test("archiving implies read and moves the item to the archived view", () => {
  const r = n.setArchived("N-1003");
  assert.equal(r.notification.read, true); assert.equal(r.counts.unread, 9);
  assert.equal(n.listNotifications({ status: "archived" }).total, 1);
  assert.equal(n.listNotifications().total, 17);
  n.setArchived("N-1003", false);
  assert.equal(n.listNotifications().total, 18);
});

test("quiet hours wrap past midnight and respect boundaries", () => {
  const q = { enabled: true, start: "22:00", end: "07:00" };
  assert.equal(n.isQuietTime("23:30", q), true);
  assert.equal(n.isQuietTime("03:00", q), true);
  assert.equal(n.isQuietTime("07:00", q), false); // end is exclusive
  assert.equal(n.isQuietTime("12:00", q), false);
  assert.equal(n.isQuietTime("23:30", { ...q, enabled: false }), false);
  assert.equal(n.isQuietTime("13:00", { enabled: true, start: "12:00", end: "14:00" }), true);
});

test("delivery: instant category delivers now on enabled channels only", () => {
  const d = n.evaluateDelivery({ category: "Billing", priority: "Normal" }, n.getPreferences(), "12:00");
  assert.equal(d.decision, "deliver-now");
  assert.deepEqual(d.channels, ["inApp", "email", "sms", "push"]);
  const appt = n.evaluateDelivery({ category: "Appointments", priority: "Normal" }, n.getPreferences(), "12:00");
  assert.deepEqual(appt.channels, ["inApp", "push"]); // email/sms off by default
});

test("delivery: quiet hours hold non-urgent, urgent bypasses", () => {
  const held = n.evaluateDelivery({ category: "Claims", priority: "High" }, n.getPreferences(), "23:15");
  assert.equal(held.decision, "held-quiet-hours"); assert.equal(held.deliverAt, "07:00");
  const urgent = n.evaluateDelivery({ category: "Claims", priority: "Urgent" }, n.getPreferences(), "23:15");
  assert.equal(urgent.decision, "deliver-now"); assert.match(urgent.reason, /bypass/);
});

test("delivery: digest frequency defers Low/Normal but not High", () => {
  const digest = n.evaluateDelivery({ category: "Benefits", priority: "Low" }, n.getPreferences(), "12:00");
  assert.equal(digest.decision, "digest"); assert.equal(digest.frequency, "weekly");
  const high = n.evaluateDelivery({ category: "Benefits", priority: "High" }, n.getPreferences(), "12:00");
  assert.equal(high.decision, "deliver-now");
});

test("delivery: off suppresses, except urgent security which stays in-app", () => {
  n.updatePreferences({ categories: { Billing: { frequency: "off" }, Security: { frequency: "off" } } });
  assert.equal(n.evaluateDelivery({ category: "Billing", priority: "Urgent" }, n.getPreferences(), "12:00").decision, "suppressed");
  const safety = n.evaluateDelivery({ category: "Security", priority: "Urgent" }, n.getPreferences(), "12:00");
  assert.equal(safety.decision, "deliver-now"); assert.deepEqual(safety.channels, ["inApp"]);
  assert.equal(n.evaluateDelivery({ category: "Security", priority: "Normal" }, n.getPreferences(), "12:00").decision, "suppressed");
});

test("delivery: no enabled channel suppresses; bad input gives field errors", () => {
  n.updatePreferences({ categories: { Policy: { channels: { inApp: false, email: false, sms: false, push: false } } } });
  assert.equal(n.evaluateDelivery({ category: "Policy", priority: "Normal" }, n.getPreferences(), "12:00").decision, "suppressed");
  const bad = n.evaluateDelivery({ category: "X", priority: "Y" }, n.getPreferences(), "25:99");
  assert.deepEqual(Object.keys(bad.errors).sort(), ["category", "priority", "time"]);
});

test("preference updates validate and merge without clobbering other categories", () => {
  const bad = n.updatePreferences({ quietHours: { enabled: true, start: "22:00", end: "22:00" },
    categories: { Billing: { frequency: "hourly" }, Nope: { frequency: "off" } } });
  assert.equal(bad.ok, false); assert.equal(Object.keys(bad.errors).length, 3);
  const ok = n.updatePreferences({ categories: { Claims: { frequency: "daily", channels: { sms: true } } } });
  assert.equal(ok.preferences.categories.Claims.frequency, "daily");
  assert.equal(ok.preferences.categories.Claims.channels.sms, true);
  assert.equal(ok.preferences.categories.Billing.frequency, "instant");
});

test("simulate stores deliverable alerts, drops suppressed ones, validates input", () => {
  const sent = n.simulate({ category: "Billing", priority: "Normal", title: "Sample alert", body: "Hello", time: "12:00" });
  assert.equal(sent.notification.id, "N-1019"); assert.equal(sent.counts.unread, 11);
  n.updatePreferences({ categories: { Billing: { frequency: "off" } } });
  const dropped = n.simulate({ category: "Billing", priority: "Normal", title: "Nope", body: "Hello", time: "12:00" });
  assert.equal(dropped.notification, null); assert.equal(dropped.counts.unread, 11);
  assert.equal(n.simulate({ category: "Billing", priority: "Normal", title: "", body: "" }).ok, false);
});

test("digest preview groups unread items in digest categories only", () => {
  const d = n.digestPreview(); // Benefits is weekly by default, 1 unread
  assert.equal(d.total, 1); assert.equal(d.groups[0].category, "Benefits");
  n.updatePreferences({ categories: { Claims: { frequency: "daily" } } });
  assert.equal(n.digestPreview().total, 4); // + 3 unread claims
});
