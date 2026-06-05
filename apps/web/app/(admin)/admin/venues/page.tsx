import Link from 'next/link';
import { revalidatePath } from 'next/cache';
import { CreateVenueSchema } from '@bidly/shared/schemas';
import { requireAdmin } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';

async function regenerateJoinCode(formData: FormData) {
  'use server';
  await requireAdmin();
  const venueId = String(formData.get('venueId'));
  const admin = createAdminClient();
  await admin.rpc('regenerate_join_code', { p_venue_id: venueId });
  revalidatePath('/admin/venues');
}

async function toggleActive(formData: FormData) {
  'use server';
  await requireAdmin();
  const venueId = String(formData.get('venueId'));
  const nextActive = formData.get('next') === 'true';
  const admin = createAdminClient();
  await admin
    .from('venues')
    .update({ is_active: nextActive, updated_at: new Date().toISOString() })
    .eq('id', venueId);
  revalidatePath('/admin/venues');
}

async function createVenue(formData: FormData) {
  'use server';
  await requireAdmin();

  const parsed = CreateVenueSchema.safeParse({
    slug: formData.get('slug'),
    name: formData.get('name'),
    address: formData.get('address') || undefined,
    city: formData.get('city') || undefined,
    country: formData.get('country') || undefined,
    timezone: formData.get('timezone') || undefined,
    basePriceCents: Number(formData.get('basePriceCents') ?? 150),
    maxBidCents: Number(formData.get('maxBidCents') ?? 5000),
  });
  if (!parsed.success) {
    throw new Error(`Invalid input: ${JSON.stringify(parsed.error.flatten().fieldErrors)}`);
  }

  const v = parsed.data;
  const supabase = createAdminClient();
  const { error } = await supabase.from('venues').insert({
    slug: v.slug,
    name: v.name,
    address: v.address ?? null,
    city: v.city,
    country: v.country,
    timezone: v.timezone,
    base_price_cents: v.basePriceCents,
    max_bid_cents: v.maxBidCents,
  });
  if (error) throw new Error(error.message);

  revalidatePath('/admin/venues');
}

export default async function AdminVenuesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string }>;
}) {
  await requireAdmin();
  const { q = '', status = 'all' } = await searchParams;

  const supabase = createAdminClient();
  let query = supabase
    .from('venues')
    .select('id, slug, name, city, base_price_cents, is_active, is_pilot, join_code, created_at')
    .order('created_at', { ascending: false });

  if (q.trim().length > 0) {
    const term = `%${q.trim()}%`;
    query = query.or(`slug.ilike.${term},name.ilike.${term},city.ilike.${term}`);
  }
  if (status === 'active') query = query.eq('is_active', true);
  if (status === 'inactive') query = query.eq('is_active', false);
  if (status === 'pilot') query = query.eq('is_pilot', true);

  const { data: venues } = await query;

  return (
    <main className="mx-auto max-w-4xl px-6 py-12">
      <h1 className="text-3xl font-bold tracking-tight">Venues</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Admin-only. Create and view venues.
      </p>

      <section className="mt-8 rounded-lg border p-6">
        <h2 className="text-lg font-semibold">Create venue</h2>
        <form action={createVenue} className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field name="slug" label="Slug" placeholder="guilty-lisbon" required />
          <Field name="name" label="Name" placeholder="Guilty Lisbon" required />
          <Field name="address" label="Address" placeholder="Rua… (optional)" />
          <Field name="city" label="City" placeholder="Lisbon" defaultValue="Lisbon" />
          <Field name="country" label="Country (ISO-2)" placeholder="PT" defaultValue="PT" />
          <Field name="timezone" label="Timezone" placeholder="Europe/Lisbon" defaultValue="Europe/Lisbon" />
          <Field name="basePriceCents" label="Base price (cents)" type="number" defaultValue="150" />
          <Field name="maxBidCents" label="Max bid (cents)" type="number" defaultValue="5000" />
          <div className="sm:col-span-2">
            <button
              type="submit"
              className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
            >
              Create venue
            </button>
          </div>
        </form>
      </section>

      <section className="mt-8">
        <div className="flex items-baseline justify-between">
          <h2 className="text-lg font-semibold">All venues</h2>
          <form className="flex gap-2" action="/admin/venues">
            <input
              type="text"
              name="q"
              defaultValue={q}
              placeholder="slug, name, city…"
              className="rounded-md border border-input bg-background px-3 py-1 text-sm"
            />
            <select
              name="status"
              defaultValue={status}
              className="rounded-md border border-input bg-background px-2 py-1 text-sm"
            >
              <option value="all">All</option>
              <option value="active">Active only</option>
              <option value="inactive">Inactive only</option>
              <option value="pilot">Pilot only</option>
            </select>
            <button type="submit" className="rounded-md border px-3 py-1 text-sm">
              Filter
            </button>
          </form>
        </div>
        {!venues || venues.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">No venues yet.</p>
        ) : (
          <table className="mt-4 w-full text-sm">
            <thead className="text-left text-muted-foreground">
              <tr>
                <th className="py-2">Slug</th>
                <th>Name</th>
                <th>City</th>
                <th>Base</th>
                <th>Active</th>
                <th>Join code</th>
                <th>QR</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {venues.map((v) => {
                const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';
                const customerUrl = `${appUrl}/v/${v.slug}`;
                const qrUrl = `/api/qr?url=${encodeURIComponent(customerUrl)}&size=256`;
                return (
                  <tr key={v.id} className="border-t align-middle">
                    <td className="py-2 font-mono">{v.slug}</td>
                    <td>{v.name}</td>
                    <td>{v.city}</td>
                    <td>€{(v.base_price_cents / 100).toFixed(2)}</td>
                    <td>{v.is_active ? 'yes' : 'no'}</td>
                    <td className="font-mono">{v.join_code}</td>
                    <td>
                      <Link
                        href={`/admin/qr/${v.id}`}
                        className="text-xs underline"
                        title={customerUrl}
                      >
                        Print sheet
                      </Link>
                      <a
                        href={qrUrl}
                        download={`jukey-${v.slug}.png`}
                        className="ml-3 text-xs underline"
                      >
                        PNG
                      </a>
                    </td>
                    <td>
                      <div className="flex flex-col gap-1 text-xs">
                        <form action={regenerateJoinCode}>
                          <input type="hidden" name="venueId" value={v.id} />
                          <button type="submit" className="underline">
                            Regenerate code
                          </button>
                        </form>
                        <form action={toggleActive}>
                          <input type="hidden" name="venueId" value={v.id} />
                          <input type="hidden" name="next" value={String(!v.is_active)} />
                          <button
                            type="submit"
                            className={v.is_active ? 'text-amber-700 underline' : 'text-green-700 underline'}
                          >
                            {v.is_active ? 'Pause' : 'Re-open'}
                          </button>
                        </form>
                        <Link
                          href={`/admin/queue?venueId=${v.id}`}
                          className="text-muted-foreground underline"
                        >
                          Queue
                        </Link>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
    </main>
  );
}

function Field({
  name,
  label,
  type = 'text',
  required,
  placeholder,
  defaultValue,
}: {
  name: string;
  label: string;
  type?: string;
  required?: boolean;
  placeholder?: string;
  defaultValue?: string;
}) {
  return (
    <label className="block">
      <span className="text-sm font-medium">{label}</span>
      <input
        name={name}
        type={type}
        required={required}
        placeholder={placeholder}
        defaultValue={defaultValue}
        className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
      />
    </label>
  );
}
