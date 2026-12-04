"use client";

export default function RouteError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div role="alert" className="surface-dashboard glass-card mx-auto max-w-xl space-y-4 p-6">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald">Rustenburg Today</p>
      <h1 className="font-serif text-3xl text-forest dark:text-cloud">This page did not load</h1>
      <p className="text-sm text-muted">{error.message || "The request failed before a page could be shown."}</p>
      <button
        type="button"
        className="press rounded-full bg-forest px-4 py-2 text-sm font-semibold text-cloud"
        onClick={() => reset()}
      >
        Try again
      </button>
    </div>
  );
}
