import { NextResponse, type NextRequest } from 'next/server';
import QRCode from 'qrcode';

export const runtime = 'nodejs';

// GET /api/qr?url=https://... &format=png|svg &size=512
// Returns the QR encoding the given URL. No auth: the URLs we encode are
// already public (/v/<slug>), so the endpoint can be linked from anywhere.
export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const target = url.searchParams.get('url');
  const format = (url.searchParams.get('format') ?? 'png').toLowerCase();
  const size = Math.max(64, Math.min(2048, Number(url.searchParams.get('size') ?? 512)));

  if (!target) {
    return NextResponse.json({ error: 'url_required' }, { status: 400 });
  }
  try {
    // Validate the URL parses; we don't restrict origin (admins might want
    // to embed staging URLs etc), but bad input should 400.
    new URL(target);
  } catch {
    return NextResponse.json({ error: 'url_invalid' }, { status: 400 });
  }

  try {
    if (format === 'svg') {
      const svg = await QRCode.toString(target, {
        type: 'svg',
        errorCorrectionLevel: 'M',
        margin: 1,
      });
      return new NextResponse(svg, {
        headers: {
          'content-type': 'image/svg+xml',
          'cache-control': 'public, max-age=86400',
        },
      });
    }
    const png = await QRCode.toBuffer(target, {
      type: 'png',
      errorCorrectionLevel: 'M',
      margin: 1,
      width: size,
    });
    return new NextResponse(new Uint8Array(png), {
      headers: {
        'content-type': 'image/png',
        'cache-control': 'public, max-age=86400',
      },
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : 'qr_failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
