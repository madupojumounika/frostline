import { STATUS_LABELS, URGENCY_META } from '../../utils/formatters';

export function UrgencyBadge({ urgency }) {
  const meta = URGENCY_META[urgency] || URGENCY_META.medium;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.badgeClass}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
      {meta.label}
    </span>
  );
}

export function RequestStatusBadge({ status }) {
  const styles = {
    submitted: 'bg-glacier-100 text-glacier-700 border-glacier-200',
    matched: 'bg-arctic-50 text-arctic-700 border-arctic-200',
    assigned: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    accepted: 'bg-sky-50 text-sky-700 border-sky-200',
    in_progress: 'bg-amber-50 text-amber-800 border-amber-200',
    escalated: 'bg-urgent-100 text-urgent-700 border-urgent-500/40',
    resolved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    cancelled: 'bg-slate-100 text-slate-600 border-slate-200',
  };
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${
        styles[status] || styles.submitted
      }`}
    >
      {STATUS_LABELS[status] || status}
    </span>
  );
}

export function VerificationBadge({ status, isSimulated }) {
  const styles = {
    verified: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    unverified: 'bg-amber-50 text-amber-800 border-amber-200',
    outdated: 'bg-rose-50 text-rose-700 border-rose-200',
  };
  const labels = {
    verified: 'Verified Stock',
    unverified: 'Unverified',
    outdated: 'Outdated (>12h)',
  };

  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span
        className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${
          styles[status] || styles.unverified
        }`}
      >
        {labels[status] || status}
      </span>
      {isSimulated && (
        <span className="inline-flex items-center rounded-md border border-glacier-200 bg-glacier-100 px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wide text-glacier-700">
          Simulated
        </span>
      )}
    </span>
  );
}

export function OperatingStatusBadge({ status }) {
  const styles = {
    open: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    limited: 'bg-amber-50 text-amber-800 border-amber-200',
    full: 'bg-urgent-100 text-urgent-700 border-urgent-500/30',
    closed: 'bg-slate-100 text-slate-600 border-slate-300',
  };
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold capitalize ${
        styles[status] || styles.open
      }`}
    >
      {status}
    </span>
  );
}
