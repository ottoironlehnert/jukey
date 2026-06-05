import { ImageResponse } from 'next/og';
import { createAdminClient } from '@/lib/supabase/admin';

export const runtime = 'nodejs'; // admin client uses node-only deps

export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export const alt = 'Pick the next song.';

export default async function VenueOG({ params }: { params: { venueSlug: string } }) {
  const admin = createAdminClient();
  const { data: venue } = await admin
    .from('venues')
    .select('name, city')
    .eq('slug', params.venueSlug)
    .eq('is_active', true)
    .maybeSingle();

  const name = venue?.name ?? 'Jukey';
  const city = venue?.city ?? 'Lisbon';

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: 80,
          background:
            'radial-gradient(ellipse 80% 60% at 10% -10%, #fbe2ef 0%, transparent 60%),' +
            'radial-gradient(ellipse 70% 50% at 110% 0%, #f2e2fb 0%, transparent 70%),' +
            '#fdfcfa',
          color: '#1a1820',
          fontFamily: 'system-ui',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 14,
            fontSize: 28,
            fontWeight: 600,
            color: '#c5126a',
          }}
        >
          <div
            style={{
              width: 48,
              height: 48,
              background: 'linear-gradient(135deg, #e91e85, #c5126a)',
              color: 'white',
              fontWeight: 800,
              fontSize: 32,
              borderRadius: 12,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            J
          </div>
          JUKEY
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          <div
            style={{
              fontSize: 28,
              color: '#6b6772',
              textTransform: 'uppercase',
              letterSpacing: '0.15em',
            }}
          >
            {city}
          </div>
          <div
            style={{ fontSize: 112, fontWeight: 800, letterSpacing: '-0.04em', lineHeight: 1 }}
          >
            {name}
          </div>
          <div style={{ fontSize: 40, color: '#1a1820', fontWeight: 600 }}>
            Pick the next song →
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            color: '#9a96a3',
            fontSize: 22,
          }}
        >
          <span>Scan • Bid • Listen</span>
          <span>jukey.music/v/{params.venueSlug}</span>
        </div>
      </div>
    ),
    { ...size },
  );
}
