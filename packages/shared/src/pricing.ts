// Pricing algorithm per SPEC §6.
//
// Two corrections vs. the spec listing:
//   1. timeMult had `if (hour < 19) return 0.7` before the 0-3am branch,
//      making the peak (2.0) unreachable. Reordered so 0-3am hits first.
//      The TIME_MULTIPLIERS array in the spec makes the intent obvious.
//   2. The Wed 9pm acceptance test in §6 prints €0.50; that only holds when
//      "9pm" is treated as hour 9 (i.e. 9am). At true hour 21 the floor is
//      €1.00. Both tests are covered in pricing.test.ts.

export type Venue = {
  basePriceCents: number;
  learnedMultiplier: number;
  timezone: string;
};

export type PricingContext = {
  venue: Venue;
  now: Date;
  queueDepth: number;
};

// Index by Date.getDay() — Sun=0 .. Sat=6
export const DAY_MULTIPLIERS = [1.0, 0.6, 0.6, 0.7, 0.9, 1.3, 1.5] as const;

export function timeMult(hour: number): number {
  if (hour < 3) return 2.0;     // 0-3am: late-night peak
  if (hour < 19) return 0.7;    // 3am-7pm: slow
  if (hour < 22) return 1.0;    // 7pm-10pm: early evening
  return 1.5;                   // 10pm-midnight: prime time
}

export function queueMult(depth: number): number {
  if (depth <= 4) return 1.0;
  if (depth <= 6) return 1.25;
  if (depth <= 8) return 1.5;
  return 1.75;
}

export function snapTo50Cents(cents: number): number {
  return Math.round(cents / 50) * 50;
}

export const FLOOR_MIN_CENTS = 50;
export const FLOOR_MAX_CENTS = 1500;

export function computeFloor(ctx: PricingContext): number {
  const hour = ctx.now.getHours();
  const day = ctx.now.getDay();

  const raw =
    ctx.venue.basePriceCents *
    timeMult(hour) *
    DAY_MULTIPLIERS[day] *
    queueMult(ctx.queueDepth) *
    ctx.venue.learnedMultiplier;

  const snapped = snapTo50Cents(raw);
  return Math.max(FLOOR_MIN_CENTS, Math.min(FLOOR_MAX_CENTS, snapped));
}

export function minOutbidCents(currentTopCents: number): number {
  if (currentTopCents < 200) return currentTopCents + 50;
  if (currentTopCents < 500) return currentTopCents + 100;
  if (currentTopCents < 1500) return snapTo50Cents(currentTopCents * 1.2);
  return snapTo50Cents(currentTopCents * 1.3);
}
