export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-glacier-300 bg-glacier-50/70 px-6 py-12 text-center">
      {Icon && (
        <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-glacier-200 bg-white text-navy-800 shadow-subtle">
          <Icon className="h-5 w-5" />
        </div>
      )}
      <h3 className="text-sm font-semibold text-navy-900">{title}</h3>
      {description && <p className="mt-1 max-w-md text-xs text-glacier-500">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
