import { revalidatePath } from 'next/cache';
import { resolveDashboardVenue, requireVenueAccess } from '@/lib/venue';
import { createAdminClient } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

async function createCode(formData: FormData) {
  'use server';
  const venueId = String(formData.get('venueId'));
  await requireVenueAccess(venueId);

  const code = String(formData.get('code') ?? '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 20);
  const name = String(formData.get('staff_name') ?? '').trim();
  if (code.length < 2 || !name) return;

  const admin = createAdminClient();
  const { error } = await admin
    .from('staff_codes')
    .insert({ venue_id: venueId, code, staff_name: name, is_active: true });
  if (error) {
    // Duplicates show as 23505; we silently no-op so the form stays usable.
    if (error.code !== '23505') throw new Error(error.message);
  }
  revalidatePath('/dashboard/staff');
}

async function toggleCode(formData: FormData) {
  'use server';
  const venueId = String(formData.get('venueId'));
  const id = String(formData.get('id'));
  const active = formData.get('active') === 'true';
  await requireVenueAccess(venueId);

  const admin = createAdminClient();
  await admin
    .from('staff_codes')
    .update({ is_active: !active })
    .eq('id', id)
    .eq('venue_id', venueId);
  revalidatePath('/dashboard/staff');
}

export default async function StaffCodesPage() {
  const { venueId } = await resolveDashboardVenue();
  const admin = createAdminClient();

  const { data: codes } = await admin
    .from('staff_codes')
    .select('id, code, staff_name, is_active, created_at')
    .eq('venue_id', venueId)
    .order('created_at', { ascending: false });

  return (
    <main className="mx-auto max-w-3xl px-6 py-10">
      <h1 className="text-2xl font-bold tracking-tight">Staff codes</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Codes customers can enter when placing a bid. A share of revenue goes to the staff
        member.
      </p>

      <section className="mt-6 rounded-lg border p-5">
        <h2 className="text-lg font-semibold">Add a code</h2>
        <form action={createCode} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <input type="hidden" name="venueId" value={venueId} />
          <input
            type="text"
            name="code"
            placeholder="JOAO"
            required
            className="col-span-1 rounded-md border border-input bg-background px-3 py-2 font-mono text-sm uppercase"
          />
          <input
            type="text"
            name="staff_name"
            placeholder="João Silva"
            required
            className="col-span-1 rounded-md border border-input bg-background px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="col-span-1 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
          >
            Create
          </button>
        </form>
      </section>

      <section className="mt-6">
        <h2 className="text-lg font-semibold">All codes</h2>
        {!codes || codes.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">No staff codes yet.</p>
        ) : (
          <ul className="mt-4 divide-y rounded-md border">
            {codes.map((c) => (
              <li key={c.id} className="flex items-center justify-between p-3 text-sm">
                <div>
                  <p className="font-mono font-semibold tracking-wider">{c.code}</p>
                  <p className="text-xs text-muted-foreground">{c.staff_name}</p>
                </div>
                <div className="flex items-center gap-3">
                  <span
                    className={
                      c.is_active
                        ? 'rounded-full bg-green-100 px-2 py-1 text-xs text-green-800'
                        : 'rounded-full bg-secondary px-2 py-1 text-xs text-muted-foreground'
                    }
                  >
                    {c.is_active ? 'Active' : 'Inactive'}
                  </span>
                  <form action={toggleCode}>
                    <input type="hidden" name="venueId" value={venueId} />
                    <input type="hidden" name="id" value={c.id} />
                    <input type="hidden" name="active" value={String(c.is_active)} />
                    <button type="submit" className="text-xs underline">
                      {c.is_active ? 'Deactivate' : 'Reactivate'}
                    </button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
