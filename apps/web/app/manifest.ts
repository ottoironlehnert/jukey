import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Jukey',
    short_name: 'Jukey',
    description: 'Bid to play your song next.',
    start_url: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#ffffff',
    theme_color: '#e91e85', // magenta primary
    icons: [
      // Next.js auto-routes app/icon.tsx to /icon and serves the dynamic
      // ImageResponse — manifest can reference that URL.
      { src: '/icon', sizes: '192x192', type: 'image/png' },
      { src: '/apple-icon', sizes: '180x180', type: 'image/png' },
    ],
  };
}
