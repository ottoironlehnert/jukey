// Shared Zod schemas per SPEC §5.
// Used on both server (API route validation) and client (form validation).

import { z } from 'zod';

export const VenueSlug = z.string().min(2).max(64).regex(/^[a-z0-9-]+$/);

export const PlaceBidSchema = z.object({
  venueId: z.string().uuid(),
  songExternalId: z.string().min(1),
  bidCents: z.number().int().min(50).max(5000), // €0.50 – €50
  staffCode: z.string().min(2).max(20).optional(),
});
export type PlaceBidInput = z.infer<typeof PlaceBidSchema>;

export const PurchaseCreditsSchema = z.object({
  amountCents: z
    .number()
    .int()
    .refine((v) => [600, 1200, 2500, 5000].includes(v), {
      message: 'Must be a valid credit bundle',
    }),
});
export type PurchaseCreditsInput = z.infer<typeof PurchaseCreditsSchema>;

export const SearchSchema = z.object({
  query: z.string().min(1).max(100),
  venueId: z.string().uuid(),
});
export type SearchInput = z.infer<typeof SearchSchema>;

// TouchTunes-style bundle ladder. priceCents = what the user pays;
// creditsCents = what they get (top tiers include a bonus).
export const CREDIT_BUNDLES = [
  { priceCents: 600, creditsCents: 600, label: '€6 = 4 songs' },
  { priceCents: 1200, creditsCents: 1200, label: '€12 = 8 songs' },
  { priceCents: 2500, creditsCents: 2700, label: '€25 = 18 songs (+€2 bonus)' },
  { priceCents: 5000, creditsCents: 5500, label: '€50 = 36 songs (+€5 bonus)' },
] as const;

export type CreditBundle = (typeof CREDIT_BUNDLES)[number];

// Admin-only venue creation. Mirrors the columns of public.venues we want
// settable via the create form; everything else uses table defaults.
export const CreateVenueSchema = z.object({
  slug: VenueSlug,
  name: z.string().min(1).max(120),
  address: z.string().max(240).optional(),
  city: z.string().min(1).max(80).default('Lisbon'),
  country: z.string().length(2).default('PT'),
  timezone: z.string().min(1).max(64).default('Europe/Lisbon'),
  basePriceCents: z.number().int().min(50).max(1000).default(150),
  maxBidCents: z.number().int().min(500).max(20_000).default(5000),
});
export type CreateVenueInput = z.infer<typeof CreateVenueSchema>;
