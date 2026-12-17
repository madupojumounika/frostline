import { Check } from 'lucide-react';

const STEPS = [
  { key: 'request', label: 'Request' },
  { key: 'match', label: 'Match' },
  { key: 'assign', label: 'Assign' },
  { key: 'assist', label: 'Assist' },
  { key: 'resolve', label: 'Resolve' },
];

function getStepIndex(status) {
  switch (status) {
    case 'submitted':
      return 0;
    case 'matched':
      return 1;
    case 'assigned':
    case 'escalated':
      return 2;
    case 'accepted':
    case 'in_progress':
      return 3;
    case 'resolved':
      return 4;
    default:
      return 0;
  }
}

export function WorkflowStepper({ status }) {
  const activeIdx = getStepIndex(status);

  return (
    <div className="flex items-center justify-between gap-1">
      {STEPS.map((step, idx) => {
        const done = idx < activeIdx || status === 'resolved';
        const current = idx === activeIdx && status !== 'resolved';
        return (
          <div key={step.key} className="flex flex-1 items-center last:flex-none">
            <div className="flex flex-col items-center gap-1">
              <div
                className={`flex h-6 w-6 items-center justify-center rounded-full border text-[11px] font-semibold transition ${
                  done
                    ? 'border-emerald-600 bg-emerald-600 text-white'
                    : current
                    ? status === 'escalated'
                      ? 'border-urgent-600 bg-urgent-100 text-urgent-700'
                      : 'border-arctic-600 bg-arctic-50 text-arctic-700'
                    : 'border-glacier-200 bg-white text-glacier-500'
                }`}
              >
                {done ? <Check className="h-3.5 w-3.5" /> : idx + 1}
              </div>
              <span
                className={`text-[10px] font-medium uppercase tracking-wider ${
                  current ? 'text-navy-900 font-semibold' : 'text-glacier-500'
                }`}
              >
                {step.label}
              </span>
            </div>
            {idx < STEPS.length - 1 && (
              <div
                className={`mx-1.5 mb-4 h-0.5 flex-1 rounded ${
                  idx < activeIdx ? 'bg-emerald-500' : 'bg-glacier-200'
                }`}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
