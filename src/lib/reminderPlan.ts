/**
 * Rolling smart-reminder plan. Pure: returns what to schedule; reminders.ts talks to the OS.
 *
 * The old plan scheduled 3 days of one-off notifications, then went silent (a "cliff").
 * Now two repeating triggers (daily + weekly) never expire, and rolling one-offs
 * (Day 1 / Day 3 / Day 7 / >80% storage) are re-planned on every app open.
 */
export type ReminderKind = 'daily_tidy' | 'recently_deleted' | 'new_clutter' | 'weekly_health' | 'storage_alert';

export type ReminderSpec = {
  id: string;
  kind: ReminderKind;
  title: string;
  body: string;
} & (
  | { trigger: 'daily'; hour: number; minute: number }
  | { trigger: 'weekly'; weekday: number; hour: number; minute: number } // weekday 1=Sunday … 7=Saturday (Expo)
  | { trigger: 'date'; at: number }
);

export type PlanInput = {
  now: Date;
  pendingBytes?: number;
  usedRatio?: number; // 0..1
  newClutterCount?: number;
  streak?: number;
  fmtBytes: (n: number) => string;
};

export const STORAGE_ALERT_RATIO = 0.8;

const atDay = (now: Date, days: number, hour: number) => {
  const d = new Date(now);
  d.setDate(d.getDate() + days);
  d.setHours(hour, 0, 0, 0);
  return d.getTime();
};

export function planReminders(i: PlanInput): ReminderSpec[] {
  const out: ReminderSpec[] = [];
  const streak = i.streak ?? 0;

  // Always-on safety net: never expires, so there is no silent cliff after day 3.
  out.push({
    id: 'daily-tidy',
    kind: 'daily_tidy',
    trigger: 'daily',
    hour: 18,
    minute: 30,
    title: streak > 1 ? `Keep your ${streak}-day streak going` : 'Quick tidy?',
    body: streak > 1 ? 'A one-minute cleanup today keeps it alive.' : 'A 1-minute scan shows new duplicates and screenshots. You choose what goes.',
  });
  out.push({
    id: 'weekly-health',
    kind: 'weekly_health',
    trigger: 'weekly',
    weekday: 1,
    hour: 10,
    minute: 0,
    title: 'Your Weekly Storage Health',
    body: 'See how your storage looks this week and what is worth clearing.',
  });

  // Day 1: Recently Deleted still holds space.
  if (i.pendingBytes && i.pendingBytes > 0) {
    out.push({
      id: 'day1-recently-deleted',
      kind: 'recently_deleted',
      trigger: 'date',
      at: atDay(i.now, 1, 10),
      title: 'Finish freeing your space',
      body: `${i.fmtBytes(i.pendingBytes)} is still in Recently Deleted. Empty it in Photos to get the space back.`,
    });
  }
  // Day 3: new clutter.
  out.push({
    id: 'day3-new-clutter',
    kind: 'new_clutter',
    trigger: 'date',
    at: atDay(i.now, 3, 11),
    title: i.newClutterCount ? `${i.newClutterCount} new items to tidy` : 'New clutter since your last scan',
    body: 'Fresh screenshots and duplicates have piled up. Open Klenzer to review them.',
  });
  // Day 7: weekly health, one-off with richer timing (the repeating weekly keeps it going afterwards).
  out.push({
    id: 'day7-weekly-health',
    kind: 'weekly_health',
    trigger: 'date',
    at: atDay(i.now, 7, 10),
    title: 'Weekly Storage Health',
    body: 'A week since your last tidy. Check your storage and clear what you do not need.',
  });
  // >80% storage alert.
  if ((i.usedRatio ?? 0) > STORAGE_ALERT_RATIO) {
    out.push({
      id: 'storage-80',
      kind: 'storage_alert',
      trigger: 'date',
      at: atDay(i.now, 1, 9),
      title: `Storage is ${Math.round((i.usedRatio ?? 0) * 100)}% full`,
      body: 'Your phone is getting tight on space. A quick Smart Cleaning can win some back.',
    });
  }
  return out.filter((s) => s.trigger !== 'date' || s.at > i.now.getTime());
}

/** OneSignal tags describing the retention journey, so campaigns can target without PII. */
export function retentionTags(i: { streak: number; usedRatio: number; pendingBytes: number; isPro: boolean; daysSinceInstall: number }): Record<string, string> {
  return {
    klenzer_streak: String(i.streak),
    klenzer_storage_pct: String(Math.round(i.usedRatio * 100)),
    klenzer_storage_over_80: i.usedRatio > STORAGE_ALERT_RATIO ? '1' : '0',
    klenzer_pending_recently_deleted: i.pendingBytes > 0 ? '1' : '0',
    klenzer_is_pro: i.isPro ? '1' : '0',
    klenzer_journey_day: String(Math.min(30, Math.max(0, Math.floor(i.daysSinceInstall)))),
  };
}
