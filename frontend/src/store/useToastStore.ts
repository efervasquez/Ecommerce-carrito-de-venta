import { create } from 'zustand';

export type ToastVariant = 'success' | 'error' | 'info';

export interface ToastItem {
  id: string;
  message: string;
  variant: ToastVariant;
  durationMs: number;
}

export interface AddToastInput {
  message: string;
  variant?: ToastVariant;
  durationMs?: number;
}

interface ToastState {
  toasts: ToastItem[];
  addToast: (input: AddToastInput) => string;
  removeToast: (id: string) => void;
  clearToasts: () => void;
}

let toastSequence = 0;
const activeTimers = new Map<string, ReturnType<typeof setTimeout>>();

export const useToastStore = create<ToastState>((set, get) => ({
  toasts: [],

  addToast: ({ message, variant = 'success', durationMs = 4000 }) => {
    const id = `toast-${++toastSequence}-${Date.now()}`;
    const item: ToastItem = { id, message, variant, durationMs };

    set((state) => ({
      toasts: [...state.toasts, item],
    }));

    if (durationMs > 0) {
      const timer = setTimeout(() => {
        activeTimers.delete(id);
        get().removeToast(id);
      }, durationMs);
      activeTimers.set(id, timer);
    }

    return id;
  },

  removeToast: (id) => {
    const timer = activeTimers.get(id);
    if (timer) {
      clearTimeout(timer);
      activeTimers.delete(id);
    }
    set((state) => ({
      toasts: state.toasts.filter((toast) => toast.id !== id),
    }));
  },

  clearToasts: () => {
    activeTimers.forEach((timer) => clearTimeout(timer));
    activeTimers.clear();
    set({ toasts: [] });
  },
}));
