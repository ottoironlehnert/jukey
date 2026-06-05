'use client';

export function PrintButton({ children }: { children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="ml-3 rounded-md bg-primary px-3 py-1 text-sm font-medium text-primary-foreground"
    >
      {children}
    </button>
  );
}
