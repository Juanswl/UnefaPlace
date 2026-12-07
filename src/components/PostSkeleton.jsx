/**
 * PostSkeleton.jsx
 * Esqueleto de carga (animate-pulse) para el feed continuo tipo Threads,
 * adaptado a modo claro y oscuro.
 */
export default function PostSkeleton({ count = 3 }) {
  return (
    <div className="divide-y divide-slate-200/80 dark:divide-zinc-800/80">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="flex animate-pulse gap-3 px-4 py-4 sm:px-5">
          <div className="h-10 w-10 shrink-0 rounded-full bg-slate-200 dark:bg-zinc-800" />
          <div className="flex-1 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="h-3.5 w-1/3 rounded bg-slate-200 dark:bg-zinc-800" />
              <div className="h-4 w-14 rounded-full bg-slate-100 dark:bg-zinc-800/70" />
            </div>
            <div className="h-2.5 w-1/2 rounded bg-slate-100 dark:bg-zinc-800/60" />
            <div className="space-y-2 pt-1">
              <div className="h-3 w-full rounded bg-slate-200 dark:bg-zinc-800" />
              <div className="h-3 w-4/5 rounded bg-slate-200 dark:bg-zinc-800" />
            </div>
            <div className="flex gap-6 pt-2">
              <div className="h-4 w-10 rounded bg-slate-100 dark:bg-zinc-800/60" />
              <div className="h-4 w-16 rounded bg-slate-100 dark:bg-zinc-800/60" />
              <div className="h-4 w-8 rounded bg-slate-100 dark:bg-zinc-800/60" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
