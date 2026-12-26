// Pure scheduling decisions, kept separate so they can be tested without timers.

/** The weekly evidence review is due once on the configured weekday, after the configured time. */
export function evidenceDue(opts: { weekday: number; nowWeekday: number; time: string; nowTime: string; today: string; lastRun: string | undefined }): boolean {
  return opts.nowWeekday === opts.weekday && opts.nowTime >= opts.time && opts.lastRun !== opts.today;
}
