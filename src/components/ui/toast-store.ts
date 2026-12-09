export type ToastType = 'success' | 'error' | 'warning' | 'confirm';

export interface ToastOptions {
  message: string;
  type?: ToastType;
  duration?: number;
  onConfirm?: () => void;
  onCancel?: () => void;
  confirmLabel?: string;
  cancelLabel?: string;
}

export interface ToastState extends ToastOptions {
  id: number;
  visible: boolean;
}

let setToast: ((toast: ToastState | null) => void) | null = null;
let counter = 0;

export function registerToastSetter(setter: (toast: ToastState | null) => void) {
  setToast = setter;
}

export function showToast(opts: ToastOptions) {
  if (!setToast) return;
  counter++;
  setToast({
    ...opts,
    id: counter,
    visible: true,
    type: opts.type ?? 'success',
    duration: opts.duration ?? (opts.type === 'confirm' ? 0 : 3500),
  });
}
