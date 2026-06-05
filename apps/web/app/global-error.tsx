'use client';

// global-error.tsx wraps the WHOLE app including the root layout. Used when
// a thrown error escapes the regular `app/error.tsx` boundary. Must include
// its own <html> + <body> tags because the root layout is unavailable.

import { useEffect } from 'react';
import * as Sentry from '@sentry/nextjs';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error, { tags: { boundary: 'global' } });
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontFamily: 'system-ui, sans-serif',
          background: 'white',
          color: 'black',
          margin: 0,
          padding: '0 1.5rem',
        }}
      >
        <div style={{ maxWidth: 420, textAlign: 'center' }}>
          <h1 style={{ fontSize: '1.5rem', fontWeight: 600, marginBottom: '0.5rem' }}>
            Jukey is having a moment.
          </h1>
          <p style={{ color: '#666', fontSize: '0.9rem', marginBottom: '1.5rem' }}>
            Something went wrong at the layout level. Reload the page; if it keeps happening
            email{' '}
            <a style={{ color: 'black' }} href="mailto:hello@jukey.music">hello@jukey.music</a>{' '}
            with the reference below.
          </p>
          {error.digest && (
            <code
              style={{
                display: 'inline-block',
                background: '#f5f5f5',
                padding: '0.25rem 0.5rem',
                borderRadius: 4,
                fontSize: '0.75rem',
                marginBottom: '1rem',
              }}
            >
              ref: {error.digest}
            </code>
          )}
          <br />
          <button
            type="button"
            onClick={() => reset()}
            style={{
              background: 'black',
              color: 'white',
              border: 'none',
              padding: '0.5rem 1.25rem',
              borderRadius: 6,
              cursor: 'pointer',
              fontSize: '0.875rem',
            }}
          >
            Reload
          </button>
        </div>
      </body>
    </html>
  );
}
