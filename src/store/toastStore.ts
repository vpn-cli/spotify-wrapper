import { create } from 'zustand';

export interface ToastItem {
  id: number;
  message: string;
  onUndo?: () => void | Promise<void>;
  onCommit?: () => void | Promise<void>;
}

interface ToastState {
  toast: ToastItem | null;
  showToast: (item: Omit<ToastItem, 'id'>) => void;
  dismissToast: (runCommit?: boolean) => void;
  undoToast: () => void;
}

let nextToastId = 1;

export const useToastStore = create<ToastState>((set, get) => ({
  toast: null,
  showToast: (item) => {
    const prev = get().toast;
    if (prev?.onCommit) {
      void prev.onCommit();
    }
    const id = nextToastId++;
    set({ toast: { ...item, id } });
  },
  dismissToast: (runCommit = true) => {
    const current = get().toast;
    if (!current) return;
    set({ toast: null });
    if (runCommit && current.onCommit) {
      void current.onCommit();
    }
  },
  undoToast: () => {
    const current = get().toast;
    if (!current) return;
    set({ toast: null });
    if (current.onUndo) {
      void current.onUndo();
    }
  },
}));
