import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { PrintButton } from '@/components/admin/PrintButton';

export const dynamic = 'force-dynamic';

const DEFAULT_COPIES = 6;

export default async function QrSheetPage({
  params,
  searchParams,
}: {
  params: Promise<{ venueId: string }>;
  searchParams: Promise<{ copies?: string }>;
}) {
  await requireAdmin();
  const { venueId } = await params;
  const { copies = String(DEFAULT_COPIES) } = await searchParams;

  const admin = createAdminClient();
  const { data: venue } = await admin
    .from('venues')
    .select('id, slug, name, city')
    .eq('id', venueId)
    .maybeSingle();
  if (!venue) notFound();

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';
  const customerUrl = `${appUrl}/v/${venue.slug}`;
  const qrUrl = `/api/qr?url=${encodeURIComponent(customerUrl)}&size=512`;
  const count = Math.max(1, Math.min(24, Number(copies) || DEFAULT_COPIES));

  return (
    <div className="bg-background">
      {/* Toolbar — hidden when printing. */}
      <div className="border-b print:hidden">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-3 text-sm">
          <div className="flex items-center gap-3">
            <Link href="/admin/venues" className="text-muted-foreground underline">
              ← Back
            </Link>
            <span className="text-muted-foreground">·</span>
            <span>
              {venue.name} <span className="font-mono text-muted-foreground">/{venue.slug}</span>
            </span>
          </div>
          <form className="flex items-center gap-2">
            <label className="text-muted-foreground">Copies</label>
            <input
              type="number"
              name="copies"
              defaultValue={count}
              min={1}
              max={24}
              className="w-16 rounded-md border border-input bg-background px-2 py-1"
            />
            <button type="submit" className="rounded-md border px-2 py-1">
              Apply
            </button>
            <PrintButton>Print</PrintButton>
          </form>
        </div>
      </div>

      {/* Print sheet. 2 columns × N rows on A4. */}
      <div className="mx-auto max-w-[210mm] p-6 print:p-0">
        <div
          className="grid grid-cols-2 gap-4 print:gap-2"
          style={{ pageBreakInside: 'auto' }}
        >
          {Array.from({ length: count }).map((_, i) => (
            <article
              key={i}
              className="flex break-inside-avoid flex-col items-center rounded-lg border p-4 text-center print:border-2"
              style={{ aspectRatio: '1 / 1.3' }}
            >
              <h2 className="text-xl font-bold tracking-tight">{venue.name}</h2>
              <p className="mt-1 text-xs uppercase tracking-wide text-muted-foreground">
                {venue.city}
              </p>

              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={qrUrl}
                alt={`QR code for ${customerUrl}`}
                className="mt-4 h-48 w-48"
              />

              <p className="mt-4 text-base font-medium">Bid to play your song next</p>
              <p className="mt-1 text-xs font-mono text-muted-foreground">{customerUrl}</p>
            </article>
          ))}
        </div>
      </div>

      <style>{`
        @media print {
          @page { size: A4; margin: 10mm; }
          header { display: none !important; }
          body { background: white !important; }
        }
      `}</style>
    </div>
  );
}
