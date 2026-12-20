export type Category = "Billing" | "Claims" | "Policy" | "Benefits" | "Security" | "Appointments";
export type Priority = "Low" | "Normal" | "High" | "Urgent";
export type Channel = "inApp" | "email" | "sms" | "push";
export type Frequency = "instant" | "daily" | "weekly" | "off";
export type StatusFilter = "all" | "unread" | "read" | "archived";

export interface NotificationItem {
  id: string; category: Category; priority: Priority; title: string; body: string;
  createdAt: string; read: boolean; archived: boolean; actionLabel: string;
}
export interface CategoryPreference { frequency: Frequency; channels: Record<Channel, boolean>; }
export interface Preferences {
  quietHours: { enabled: boolean; start: string; end: string };
  categories: Record<Category, CategoryPreference>;
}
export interface Counts {
  total: number; unread: number; archived: number;
  unreadByCategory: Record<Category, number>;
}
export interface DeliveryDecision {
  decision: "deliver-now" | "held-quiet-hours" | "digest" | "suppressed";
  channels: Channel[]; reason: string; deliverAt?: string; frequency?: Frequency;
}
