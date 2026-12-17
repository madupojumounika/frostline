import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, X } from 'lucide-react';

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'primary',
  onConfirm,
  onClose,
  loading = false,
}) {
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-navy-950/50 backdrop-blur-sm"
            onClick={onClose}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            className="relative z-10 w-full max-w-md rounded-xl border border-glacier-200 bg-white p-6 shadow-elevated"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                {variant === 'urgent' && (
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-urgent-100 text-urgent-600">
                    <AlertTriangle className="h-5 w-5" />
                  </div>
                )}
                <h3 className="text-base font-semibold text-navy-900">{title}</h3>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-md p-1 text-glacier-500 hover:bg-glacier-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2.5 text-sm text-glacier-700">{description}</p>
            <div className="mt-5 flex justify-end gap-2.5">
              <button type="button" onClick={onClose} className="btn-secondary">
                {cancelLabel}
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={onConfirm}
                className={variant === 'urgent' ? 'btn-urgent' : 'btn-primary'}
              >
                {loading ? 'Processing...' : confirmLabel}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
