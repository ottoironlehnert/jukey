import { revalidatePath } from 'next/cache';
import { resolveDashboardVenue, requireVenueAccess } from '@/lib/venue';
import { createAdminClient } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

const DAYS: Array<{ key: string; label: string }> = [
  { key: 'mon', label: 'Mon' },
  { key: 'tue', label: 'Tue' },
  { key: 'wed', label: 'Wed' },
  { key: 'thu', label: 'Thu' },
  { key: 'fri', label: 'Fri' },
  { key: 'sat', label: 'Sat' },
  { key: 'sun', label: 'Sun' },
];

type OpeningHours = Record<string, { open: string; close: string } | null>;

async function saveSettings(formData: FormData) {
  'use server';
  const venueId = String(formData.get('venueId'));
  await requireVenueAccess(venueId);

  const basePrice = Math.max(50, Math.min(1000, Number(formData.get('basePriceCents') ?? 150)));
  const maxBid = Math.max(500, Math.min(20_000, Number(formData.get('maxBidCents') ?? 5000)));

  const hours: OpeningHours = {};
  for (const d of DAYS) {
    const closed = formData.get(`${d.key}_closed`) === 'on';
    if (closed) {
      hours[d.key] = null;
    } else {
      hours[d.key] = {
        open: String(formData.get(`${d.key}_open`) ?? '18:00'),
        close: String(formData.get(`${d.key}_close`) ?? '02:00'),
      };
    }
  }

  const admin = createAdminClient();
  const { error } = await admin
    .from('venues')
    .update({
      base_price_cents: basePrice,
      max_bid_cents: maxBid,
      opening_hours: hours,
      updated_at: new Date().toISOString(),
    })
    .eq('id', venueId);
  if (error) throw new Error(error.message);

  revalidatePath('/dashboard/settings');
}

export default async function SettingsPage() {
  const { venueId } = await resolveDashboardVenue();
  const admin = createAdminClient();

  const { data: venue } = await admin
    .from('venues')
    .select('id, name, slug, base_price_cents, max_bid_cents, opening_hours, is_pilot, pilot_ends_at')
    .eq('id', venueId)
    .maybeSingle();
  if (!venue) return null;

  const hours = (venue.opening_hours ?? {}) as OpeningHours;

  return (
    <main className="mx-auto max-w-3xl px-6 py-10">
      <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {venue.name} — <span className="font-mono">/{venue.slug}</span>
      </p>

      {venue.is_pilot && (
        <p className="mt-4 rounded-md border border-amber-500 bg-amber-50 p-3 text-sm text-amber-900">
          You&apos;re on the free pilot — you keep 100% of revenue
          {venue.pilot_ends_at
            ? ` until ${new Date(venue.pilot_ends_at).toLocaleDateString()}.`
            : '.'}
        </p>
      )}

      <form action={saveSettings} className="mt-6 space-y-6">
        <input type="hidden" name="venueId" value={venueId} />

        <section className="rounded-lg border p-5">
          <h2 className="text-lg font-semibold">Pricing</h2>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field
              name="basePriceCents"
              label="Base price (cents)"
              type="number"
              defaultValue={String(venue.base_price_cents)}
              hint="Bottom of the dynamic floor. Multipliers stretch this up & down."
            />
            <Field
              name="maxBidCents"
              label="Max bid cap (cents)"
              type="number"
              defaultValue={String(venue.max_bid_cents)}
              hint="Hard ceiling per bid."
            />
          </div>
        </section>

        <section className="rounded-lg border p-5">
          <h2 className="text-lg font-semibold">Opening hours</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Used for pricing windows and to gate the player.
          </p>
          <div className="mt-4 space-y-2">
            {DAYS.map((d) => {
              const h = hours[d.key] ?? null;
              const closed = h === null;
              return (
                <div key={d.key} className="grid grid-cols-12 items-center gap-2 text-sm">
                  <span className="col-span-2 font-medium">{d.label}</span>
                  <label className="col-span-3 flex items-center gap-2">
                    <input
                      type="checkbox"
                      name={`${d.key}_closed`}
                      defaultChecked={closed}
                    />
                    Closed
                  </label>
                  <input
                    type="time"
                    name={`${d.key}_open`}
                    defaultValue={h?.open ?? '18:00'}
                    className="col-span-3 rounded-md border border-input bg-background px-2 py-1"
                  />
                  <input
                    type="time"
                    name={`${d.key}_close`}
                    defaultValue={h?.close ?? '02:00'}
                    className="col-span-3 rounded-md border border-input bg-background px-2 py-1"
                  />
                </div>
              );
            })}
          </div>
        </section>

        <button
          type="submit"
          className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
        >
          Save settings
        </button>
      </form>
    </main>
  );
}

function Field({
  name,
  label,
  type = 'text',
  defaultValue,
  hint,
}: {
  name: string;
  label: string;
  type?: string;
  defaultValue?: string;
  hint?: string;
}) {
  return (
    <label className="block">
      <span className="text-sm font-medium">{label}</span>
      <input
        name={name}
        type={type}
        defaultValue={defaultValue}
        className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
      />
      {hint && <span className="mt-1 block text-xs text-muted-foreground">{hint}</span>}
    </label>
  );
}
