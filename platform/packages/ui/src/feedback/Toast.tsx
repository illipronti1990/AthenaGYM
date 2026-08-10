'use client';

import { Toaster, toast } from 'sonner';
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  type ReactNode,
} from 'react';
import { humanizeErrorMessage } from './humanizeErrorMessage';

export type ToastTone = 'ok' | 'success' | 'error' | 'warn' | 'warning' | 'info';

const ToastCtx = createContext<{
  push: (message: string, tone?: ToastTone) => void;
} | null>(null);

function pushToast(message: string, tone: ToastTone = 'ok') {
  const text = tone === 'error' ? humanizeErrorMessage(message) : message;
  if (tone === 'error') toast.error(text);
  else if (tone === 'warn' || tone === 'warning') toast.warning(text);
  else if (tone === 'info') toast.info(text);
  else toast.success(text);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const push = useCallback((message: string, tone: ToastTone = 'ok') => {
    pushToast(message, tone);
  }, []);

  const value = useMemo(() => ({ push }), [push]);

  return (
    <ToastCtx.Provider value={value}>
      {children}
      <Toaster
        theme="dark"
        position="bottom-right"
        richColors
        closeButton
        toastOptions={{
          className: 'movvo-sonner',
          duration: 4000,
        }}
      />
    </ToastCtx.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastCtx);
  if (!ctx) throw new Error('useToast requires ToastProvider');
  return ctx;
}
