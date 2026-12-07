export type AppToastTone = 'ok' | 'warn' | 'err';

export interface AppToastPayload {
  id: number;
  tone: AppToastTone;
  message: string;
}

type ToastListener = (toast: AppToastPayload) => void;

const listeners = new Set<ToastListener>();
let seq = 1;

export function notifyAppToast(tone: AppToastTone, message: string): void {
  const clean = message.trim();
  if (!clean) return;
  const payload: AppToastPayload = {
    id: seq++,
    tone,
    message: clean,
  };
  listeners.forEach((listener) => {
    try {
      listener(payload);
    } catch {
      // Ignore subscriber errors
    }
  });
}

export function subscribeAppToasts(listener: ToastListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
