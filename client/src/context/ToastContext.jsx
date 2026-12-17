import { createContext, useContext, useState, useCallback } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, AlertTriangle, Info, X } from 'lucide-react';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback(
    ({ title, message, variant = 'info', duration = 4500 }) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, title, message, variant }]);
      if (duration > 0) {
        setTimeout(() => removeToast(id), duration);
      }
    },
    [removeToast]
  );

  return (
    <ToastContext.Provider value={{ addToast }}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed bottom-4 right-4 z-[100] flex w-full max-w-sm flex-col gap-2.5 px-4 sm:px-0"
      >
        <AnimatePresence>
          {toasts.map((t) => {
            const Icon =
              t.variant === 'success'
                ? CheckCircle2
                : t.variant === 'error' || t.variant === 'urgent'
                ? AlertTriangle
                : Info;
            const ringClass =
              t.variant === 'urgent'
                ? 'border-urgent-500/40 bg-urgent-50 text-navy-900'
                : t.variant === 'error'
                ? 'border-red-300 bg-red-50 text-red-950'
                : t.variant === 'success'
                ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
                : 'border-glacier-200 bg-white text-navy-900';

            return (
              <motion.div
                key={t.id}
                initial={{ opacity: 0, y: 12, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.97 }}
                className={`pointer-events-auto flex items-start gap-3 rounded-xl border p-3.5 shadow-elevated ${ringClass}`}
              >
                <Icon
                  className={`mt-0.5 h-4 w-4 shrink-0 ${
                    t.variant === 'urgent'
                      ? 'text-urgent-600'
                      : t.variant === 'error'
                      ? 'text-red-600'
                      : t.variant === 'success'
                      ? 'text-emerald-600'
                      : 'text-arctic-600'
                  }`}
                />
                <div className="min-w-0 flex-1">
                  {t.title && <p className="text-sm font-semibold leading-tight">{t.title}</p>}
                  {t.message && <p className="mt-0.5 text-xs opacity-85">{t.message}</p>}
                </div>
                <button
                  type="button"
                  onClick={() => removeToast(t.id)}
                  className="rounded p-0.5 opacity-60 hover:opacity-100"
                  aria-label="Dismiss notification"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}
