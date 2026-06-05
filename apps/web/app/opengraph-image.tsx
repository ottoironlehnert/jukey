import { ImageResponse } from 'next/og';

export const runtime = 'edge';

export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export const alt = 'Jukey · Bid to play your song next.';

export default function OG() {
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
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <div
            style={{
              width: 72,
              height: 72,
              background: 'linear-gradient(135deg, #e91e85, #c5126a)',
              color: 'white',
              fontWeight: 800,
              fontSize: 52,
              borderRadius: 18,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              letterSpacing: '-0.04em',
            }}
          >
            J
          </div>
          <div
            style={{
              fontSize: 36,
              fontWeight: 700,
              letterSpacing: '-0.02em',
            }}
          >
            Jukey
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div style={{ fontSize: 96, fontWeight: 800, letterSpacing: '-0.04em', lineHeight: 1 }}>
            Bid to play your
            <br />
            song next.
          </div>
          <div style={{ fontSize: 32, color: '#6b6772', fontWeight: 500 }}>
            Scan, search, outbid the room.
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
          <span>jukey.music</span>
          <span>Live in Lisbon · pilot</span>
        </div>
      </div>
    ),
    { ...size },
  );
}
