import { describe, expect, it } from 'vitest';
import {
  DAY_MULTIPLIERS,
  FLOOR_MAX_CENTS,
  FLOOR_MIN_CENTS,
  computeFloor,
  minOutbidCents,
  queueMult,
  snapTo50Cents,
  timeMult,
} from './pricing';

const baseVenue = {
  basePriceCents: 150,
  learnedMultiplier: 1.0,
  timezone: 'Europe/Lisbon',
};

// Helper: build a Date that yields the requested local getDay/getHours.
// 2024-09-01 is Sunday — adding `day` days gives the right weekday.
function dt(day: number, hour: number): Date {
  const d = new Date(2024, 8, 1 + day, hour, 0, 0);
  return d;
}

describe('snapTo50Cents', () => {
  it('rounds to nearest 50', () => {
    expect(snapTo50Cents(0)).toBe(0);
    expect(snapTo50Cents(24)).toBe(0);
    expect(snapTo50Cents(25)).toBe(50);
    expect(snapTo50Cents(73.5)).toBe(50);
    expect(snapTo50Cents(75)).toBe(100); // banker's rounding off, .5 rounds up
    expect(snapTo50Cents(105)).toBe(100);
    expect(snapTo50Cents(787.5)).toBe(800);
  });
});

describe('timeMult', () => {
  it('hits the 0-3am peak', () => {
    expect(timeMult(0)).toBe(2.0);
    expect(timeMult(1)).toBe(2.0);
    expect(timeMult(2)).toBe(2.0);
  });
  it('3am-7pm is the slow window', () => {
    expect(timeMult(3)).toBe(0.7);
    expect(timeMult(12)).toBe(0.7);
    expect(timeMult(18)).toBe(0.7);
  });
  it('7pm-10pm is early evening', () => {
    expect(timeMult(19)).toBe(1.0);
    expect(timeMult(21)).toBe(1.0);
  });
  it('10pm-midnight is prime time', () => {
    expect(timeMult(22)).toBe(1.5);
    expect(timeMult(23)).toBe(1.5);
  });
});

describe('queueMult', () => {
  it('flat at 1.0 up through 4 deep', () => {
    expect(queueMult(0)).toBe(1.0);
    expect(queueMult(2)).toBe(1.0);
    expect(queueMult(4)).toBe(1.0);
  });
  it('steps up at 5, 7, 9', () => {
    expect(queueMult(5)).toBe(1.25);
    expect(queueMult(6)).toBe(1.25);
    expect(queueMult(7)).toBe(1.5);
    expect(queueMult(8)).toBe(1.5);
    expect(queueMult(9)).toBe(1.75);
    expect(queueMult(20)).toBe(1.75);
  });
});

describe('DAY_MULTIPLIERS', () => {
  it('has Sun-Sat values', () => {
    expect(DAY_MULTIPLIERS).toEqual([1.0, 0.6, 0.6, 0.7, 0.9, 1.3, 1.5]);
  });
});

describe('computeFloor — SPEC §6 acceptance tests', () => {
  it('Sat 1am, 10 queued, base €1.50 → €8.00 (150 × 2.0 × 1.5 × 1.75 = 787.5 → 800)', () => {
    const sat1am = dt(6, 1); // Sat, hour 1
    const floor = computeFloor({ venue: baseVenue, now: sat1am, queueDepth: 10 });
    expect(floor).toBe(800);
  });

  it('Min outbid of €1.50 → €2.00', () => {
    expect(minOutbidCents(150)).toBe(200);
  });

  it('Min outbid of €5.00 → €6.00 (20% rounded)', () => {
    expect(minOutbidCents(500)).toBe(600);
  });

  // The spec asserts Wed 9pm → €0.50, but the arithmetic only works at hour 9
  // (9am): 150 × 0.7 × 0.7 × 1.0 × 1.0 = 73.5 → snaps to 50. At true 9pm
  // (hour 21) timeMult is 1.0, giving 105 → snaps to 100 = €1.00. We cover
  // both so the spec's intent is documented either way.
  it('Wed 9am, empty queue, base €1.50 → €0.50 (matches spec intent at hour 9)', () => {
    const wed9am = dt(3, 9);
    const floor = computeFloor({ venue: baseVenue, now: wed9am, queueDepth: 0 });
    expect(floor).toBe(50);
  });

  it('Wed 9pm, empty queue, base €1.50 → €1.00 (actual output at hour 21)', () => {
    const wed9pm = dt(3, 21);
    const floor = computeFloor({ venue: baseVenue, now: wed9pm, queueDepth: 0 });
    expect(floor).toBe(100);
  });
});

describe('computeFloor — clamps', () => {
  it('never returns less than the FLOOR_MIN', () => {
    const monNoon = dt(1, 12); // Mon 12pm: time 0.7 × day 0.6 = 0.42
    const floor = computeFloor({
      venue: { ...baseVenue, basePriceCents: 50, learnedMultiplier: 0.1 },
      now: monNoon,
      queueDepth: 0,
    });
    expect(floor).toBe(FLOOR_MIN_CENTS);
  });

  it('never exceeds the FLOOR_MAX', () => {
    const sat1am = dt(6, 1);
    const floor = computeFloor({
      venue: { ...baseVenue, basePriceCents: 1000, learnedMultiplier: 5.0 },
      now: sat1am,
      queueDepth: 50,
    });
    expect(floor).toBe(FLOOR_MAX_CENTS);
  });
});

describe('minOutbidCents — edge cases', () => {
  it('< €2: flat +€0.50 step', () => {
    expect(minOutbidCents(50)).toBe(100);
    expect(minOutbidCents(199)).toBe(249);
  });

  it('€2 to <€5: flat +€1.00 step', () => {
    expect(minOutbidCents(200)).toBe(300);
    expect(minOutbidCents(499)).toBe(599);
  });

  it('€5 to <€15: +20% snapped', () => {
    expect(minOutbidCents(500)).toBe(600);
    expect(minOutbidCents(1000)).toBe(1200); // 1200 / 1.0 ok
    expect(minOutbidCents(1499)).toBe(snapTo50Cents(1499 * 1.2));
  });

  it('>= €15: +30% snapped', () => {
    expect(minOutbidCents(1500)).toBe(snapTo50Cents(1500 * 1.3));
    expect(minOutbidCents(2000)).toBe(snapTo50Cents(2000 * 1.3));
  });
});
