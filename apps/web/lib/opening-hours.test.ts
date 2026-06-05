import { describe, expect, it } from 'vitest';
import { isWithinOpeningHours } from './opening-hours';

// Reference dates pinned via UTC so the venue's local-time math is exercised
// regardless of where the test runs.
//
// Lisbon = Europe/Lisbon (UTC+0 in winter, UTC+1 in summer). All tests
// pinned to dates in CET/WET months for predictability.

describe('isWithinOpeningHours', () => {
  const lateNightBar = {
    fri: { open: '20:00', close: '03:00' },
    sat: { open: '20:00', close: '03:00' },
    sun: null, // closed Sunday
  };

  it('returns true for a Friday at 23:00 in Lisbon', () => {
    // 2026-01-09 is a Friday. 23:00 Lisbon (UTC+0 in January) = 23:00 UTC.
    const now = new Date('2026-01-09T23:00:00Z');
    expect(isWithinOpeningHours(lateNightBar, 'Europe/Lisbon', now)).toBe(true);
  });

  it('returns true at 01:30 Saturday (still Friday operating-window)', () => {
    // Friday's window closes 03:00 Saturday morning. At 01:30 Sat we should
    // still be "open" by Friday's row.
    const now = new Date('2026-01-10T01:30:00Z');
    expect(isWithinOpeningHours(lateNightBar, 'Europe/Lisbon', now)).toBe(true);
  });

  it('returns false at 17:00 Friday (before open)', () => {
    const now = new Date('2026-01-09T17:00:00Z');
    expect(isWithinOpeningHours(lateNightBar, 'Europe/Lisbon', now)).toBe(false);
  });

  it('returns false on a Sunday (explicitly closed)', () => {
    const now = new Date('2026-01-11T22:00:00Z');
    expect(isWithinOpeningHours(lateNightBar, 'Europe/Lisbon', now)).toBe(false);
  });

  it('returns true for missing opening_hours (defensive default)', () => {
    expect(isWithinOpeningHours(null, 'Europe/Lisbon')).toBe(true);
    expect(isWithinOpeningHours({}, 'Europe/Lisbon')).toBe(true);
  });

  it('respects venue timezone — same UTC instant differs by venue', () => {
    const sf = { mon: { open: '10:00', close: '23:00' } };
    // Monday 10:00 SF = 18:00 UTC (PST, winter).
    const tenAmSF = new Date('2026-01-12T18:00:00Z');
    expect(isWithinOpeningHours(sf, 'America/Los_Angeles', tenAmSF)).toBe(true);
    // Same instant in Lisbon is Monday 18:00 — which is also inside the
    // SF venue's local 10:00 window for a venue in LA tz, but if the venue
    // ITSELF is in Lisbon, Monday isn't declared open so it returns false.
    const lisbonClosedMon = { mon: { open: '20:00', close: '23:00' } };
    expect(isWithinOpeningHours(lisbonClosedMon, 'Europe/Lisbon', tenAmSF)).toBe(false);
  });
});
