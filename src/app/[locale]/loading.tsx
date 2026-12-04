export default function LocaleLoading() {
  return (
    <div className="space-y-4 px-1 py-6" aria-busy="true" aria-live="polite">
      <div className="h-10 w-2/5 max-w-sm animate-pulse rounded-xl bg-white/70 dark:bg-white/10" />
      <div className="h-40 animate-pulse rounded-2xl bg-white/60 dark:bg-white/10" />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div className="h-28 animate-pulse rounded-2xl bg-white/55 dark:bg-white/10" />
        <div className="h-28 animate-pulse rounded-2xl bg-white/55 dark:bg-white/10" />
        <div className="h-28 animate-pulse rounded-2xl bg-white/55 dark:bg-white/10" />
      </div>
      <span className="sr-only">Loading</span>
    </div>
  );
}
