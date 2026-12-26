/**
 * PostSkeleton.jsx
 * Esqueleto de carga minimalista estilo X (#EFF3F4 en claro, #16181C / #2F3336 en oscuro)
 * para el feed plano continuo.
 */
export default function PostSkeleton({ count = 3 }) {
  return (
    <div className="divide-y divide-[#EFF3F4] bg-white dark:divide-[#2F3336] dark:bg-black">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="flex animate-pulse gap-3 px-4 py-3.5 sm:px-5">
          <div className="h-10 w-10 shrink-0 rounded-full bg-[#EFF3F4] dark:bg-[#2F3336]" />
          <div className="min-w-0 flex-1 space-y-2.5">
            <div className="flex items-center gap-2">
              <div className="h-3.5 w-28 rounded-full bg-[#EFF3F4] dark:bg-[#2F3336]" />
              <div className="h-3 w-20 rounded-full bg-[#EFF3F4]/80 dark:bg-[#16181C]" />
              <div className="ml-auto h-4 w-14 rounded-full bg-[#EFF3F4]/80 dark:bg-[#16181C]" />
            </div>
            <div className="space-y-2 pt-0.5">
              <div className="h-3 w-full rounded-full bg-[#EFF3F4] dark:bg-[#2F3336]" />
              <div className="h-3 w-4/5 rounded-full bg-[#EFF3F4]/90 dark:bg-[#16181C]" />
            </div>
            <div className="flex items-center gap-8 pt-1.5">
              <div className="h-3.5 w-9 rounded-full bg-[#EFF3F4]/80 dark:bg-[#16181C]" />
              <div className="h-3.5 w-9 rounded-full bg-[#EFF3F4]/80 dark:bg-[#16181C]" />
              <div className="h-3.5 w-6 rounded-full bg-[#EFF3F4]/80 dark:bg-[#16181C]" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
