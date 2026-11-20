import { useEffect, useState } from 'react';
import { CheckCircle, AlertTriangle, X, Trash2 } from 'lucide-react';

export type ToastType = 'success' | 'error' | 'warning' | 'confirm';

export interface ToastOptions {
  message: string;
  type?: ToastType;
  duration?: number; // ms, 0 = kein auto-close
  onConfirm?: () => void;
  onCancel?: () => void;
  confirmLabel?: string;
  cancelLabel?: string;
}

interface ToastState extends ToastOptions {
  id: number;
  visible: boolean;
}

let _setToast: ((t: ToastState | null) => void) | null = null;
let _counter = 0;

export function showToast(opts: ToastOptions) {
  if (!_setToast) return;
  _counter++;
  _setToast({ ...opts, id: _counter, visible: true, type: opts.type ?? 'success', duration: opts.duration ?? (opts.type === 'confirm' ? 0 : 3500) });
}

export function ToastProvider() {
  const [toast, setToast] = useState<ToastState | null>(null);
  _setToast = setToast;

  useEffect(() => {
    if (!toast || toast.duration === 0) return;
    const t = setTimeout(() => setToast(null), toast.duration);
    return () => clearTimeout(t);
  }, [toast]);

  if (!toast) return null;

  const icons: Record<ToastType, React.ReactNode> = {
    success: <CheckCircle className="w-5 h-5 text-green-500 flex-shrink-0" />,
    error: <X className="w-5 h-5 text-red-500 flex-shrink-0" />,
    warning: <AlertTriangle className="w-5 h-5 text-orange-500 flex-shrink-0" />,
    confirm: <Trash2 className="w-5 h-5 text-red-500 flex-shrink-0" />,
  };

  const bgColors: Record<ToastType, string> = {
    success: 'bg-white border-green-200',
    error: 'bg-white border-red-200',
    warning: 'bg-white border-orange-200',
    confirm: 'bg-white border-red-200',
  };

  return (
    <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[9998] w-full max-w-sm px-4"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
      <div className={`rounded-xl border shadow-xl px-4 py-3.5 flex items-start gap-3 ${bgColors[toast.type!]}`}
        role="alertdialog" aria-live="assertive">
        {icons[toast.type!]}
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-dark-blue-900 leading-snug">{toast.message}</p>
          {toast.type === 'confirm' && (
            <div className="flex gap-2 mt-3">
              <button
                onClick={() => { toast.onConfirm?.(); setToast(null); }}
                className="flex-1 py-1.5 bg-red-600 text-white text-sm font-medium rounded-lg hover:bg-red-700"
              >
                {toast.confirmLabel ?? 'Löschen'}
              </button>
              <button
                onClick={() => { toast.onCancel?.(); setToast(null); }}
                className="flex-1 py-1.5 bg-anthracite-100 text-anthracite-700 text-sm font-medium rounded-lg hover:bg-anthracite-200"
              >
                {toast.cancelLabel ?? 'Abbrechen'}
              </button>
            </div>
          )}
        </div>
        {toast.type !== 'confirm' && (
          <button onClick={() => setToast(null)} className="flex-shrink-0 text-anthracite-400 hover:text-anthracite-600">
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
}
