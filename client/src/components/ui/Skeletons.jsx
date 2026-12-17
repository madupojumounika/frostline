export function CardSkeleton({ rows = 3 }) {
  return (
    <div className="panel animate-pulse p-5">
      <div className="h-4 w-1/3 rounded bg-glacier-200" />
      <div className="mt-4 space-y-2.5">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="h-3 w-full rounded bg-glacier-100" />
        ))}
      </div>
    </div>
  );
}

export function KpiGridSkeleton({ count = 4 }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="panel animate-pulse p-5">
          <div className="h-3 w-24 rounded bg-glacier-200" />
          <div className="mt-3 h-7 w-16 rounded bg-glacier-200" />
          <div className="mt-2 h-2.5 w-32 rounded bg-glacier-100" />
        </div>
      ))}
    </div>
  );
}
