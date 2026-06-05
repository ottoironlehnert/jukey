import { ImageResponse } from 'next/og';

export const runtime = 'edge';

export const size = { width: 192, height: 192 };
export const contentType = 'image/png';

export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'linear-gradient(135deg, #e91e85, #c5126a)',
          color: 'white',
          fontSize: 132,
          fontWeight: 800,
          letterSpacing: '-0.05em',
          borderRadius: 44,
        }}
      >
        J
      </div>
    ),
    { ...size },
  );
}
