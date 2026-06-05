import { describe, expect, it } from 'vitest';
import {
  CREDIT_BUNDLES,
  CreateVenueSchema,
  PlaceBidSchema,
  PurchaseCreditsSchema,
  SearchSchema,
  VenueSlug,
} from './schemas';

describe('VenueSlug', () => {
  it('accepts kebab-case slugs', () => {
    expect(VenueSlug.parse('guilty-lisbon')).toBe('guilty-lisbon');
    expect(VenueSlug.parse('ab')).toBe('ab');
  });
  it('rejects uppercase or symbols', () => {
    expect(() => VenueSlug.parse('GuiltyLisbon')).toThrow();
    expect(() => VenueSlug.parse('guilty_lisbon')).toThrow();
    expect(() => VenueSlug.parse('a')).toThrow();
  });
});

describe('PlaceBidSchema', () => {
  const ok = {
    venueId: '11111111-1111-1111-1111-111111111111',
    songExternalId: 'dQw4w9WgXcQ',
    bidCents: 200,
  };
  it('accepts a valid bid', () => {
    expect(PlaceBidSchema.parse(ok)).toMatchObject(ok);
  });
  it('rejects bids outside €0.50–€50', () => {
    expect(() => PlaceBidSchema.parse({ ...ok, bidCents: 49 })).toThrow();
    expect(() => PlaceBidSchema.parse({ ...ok, bidCents: 5001 })).toThrow();
  });
  it('rejects non-uuid venue id', () => {
    expect(() => PlaceBidSchema.parse({ ...ok, venueId: 'nope' })).toThrow();
  });
});

describe('PurchaseCreditsSchema', () => {
  it('accepts the four bundle sizes', () => {
    for (const b of CREDIT_BUNDLES) {
      expect(PurchaseCreditsSchema.parse({ amountCents: b.priceCents }).amountCents).toBe(
        b.priceCents,
      );
    }
  });
  it('rejects unknown amounts', () => {
    expect(() => PurchaseCreditsSchema.parse({ amountCents: 999 })).toThrow();
  });
});

describe('SearchSchema', () => {
  it('requires a non-empty query and uuid venue id', () => {
    expect(() => SearchSchema.parse({ query: '', venueId: 'x' })).toThrow();
    expect(
      SearchSchema.parse({ query: 'oasis', venueId: '11111111-1111-1111-1111-111111111111' }),
    ).toBeTruthy();
  });
});

describe('CreateVenueSchema', () => {
  it('applies defaults', () => {
    const v = CreateVenueSchema.parse({ slug: 'guilty', name: 'Guilty Bar' });
    expect(v.city).toBe('Lisbon');
    expect(v.country).toBe('PT');
    expect(v.basePriceCents).toBe(150);
    expect(v.maxBidCents).toBe(5000);
  });
});
