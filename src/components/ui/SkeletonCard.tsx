// Skeleton-Ladezustand: zeigt pulsierende Platzhalter statt eines Spinners
export function SkeletonCard({ rows = 3 }: { rows?: number }) {
  return (
    <div className="bg-white rounded-xl border border-anthracite-100 p-6 animate-pulse">
      <div className="h-5 bg-anthracite-200 rounded w-1/3 mb-4" />
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className={`h-4 bg-anthracite-100 rounded mb-3 ${i % 2 === 0 ? 'w-full' : 'w-3/4'}`} />
      ))}
    </div>
  );
}

export function SkeletonList({ items = 4 }: { items?: number }) {
  return (
    <div className="bg-white rounded-xl border border-anthracite-100 overflow-hidden animate-pulse">
      <div className="p-6 border-b border-anthracite-100">
        <div className="h-5 bg-anthracite-200 rounded w-1/4" />
      </div>
      <div className="divide-y divide-anthracite-100">
        {Array.from({ length: items }).map((_, i) => (
          <div key={i} className="p-4 flex items-center gap-4">
            <div className="w-10 h-10 bg-anthracite-200 rounded-lg flex-shrink-0" />
            <div className="flex-1 space-y-2">
              <div className="h-4 bg-anthracite-200 rounded w-2/3" />
              <div className="h-3 bg-anthracite-100 rounded w-1/3" />
            </div>
            <div className="w-20 h-6 bg-anthracite-100 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function SkeletonStats() {
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 animate-pulse">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="bg-white rounded-xl p-5 border border-anthracite-100">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 bg-anthracite-200 rounded-lg" />
            <div className="h-3 bg-anthracite-100 rounded w-16" />
          </div>
          <div className="h-8 bg-anthracite-200 rounded w-12" />
        </div>
      ))}
    </div>
  );
}
