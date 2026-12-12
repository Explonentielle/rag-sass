'use client';

import { createContext, useCallback, useContext, useRef, useState } from 'react';
import { Dialog, DialogActions } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';

export interface ConfirmOptions {
  title: string;
  message?: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** danger : suppression ou action définitive. */
  tone?: 'danger' | 'primary';
}

type Confirm = (options: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<Confirm | null>(null);

// Remplace window.confirm() : même usage (une promesse de oui/non), dans une
// fenêtre accessible et à la charte plutôt que la boîte du navigateur.
export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [options, setOptions] = useState<ConfirmOptions | null>(null);
  const resolver = useRef<((value: boolean) => void) | null>(null);

  const confirm = useCallback<Confirm>((next) => {
    resolver.current?.(false);
    setOptions(next);
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
    });
  }, []);

  function settle(value: boolean) {
    resolver.current?.(value);
    resolver.current = null;
    setOptions(null);
  }

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <Dialog open={options !== null} onClose={() => settle(false)} title={options?.title ?? ''}>
        {options?.message && <div className="text-sm text-slate-600">{options.message}</div>}
        <DialogActions>
          <Button variant="secondary" data-autofocus={options?.tone === 'danger' ? true : undefined} onClick={() => settle(false)}>
            {options?.cancelLabel ?? 'Annuler'}
          </Button>
          <Button
            variant={options?.tone === 'danger' ? 'destructive' : 'primary'}
            data-autofocus={options?.tone === 'danger' ? undefined : true}
            onClick={() => settle(true)}
          >
            {options?.confirmLabel ?? 'Confirmer'}
          </Button>
        </DialogActions>
      </Dialog>
    </ConfirmContext.Provider>
  );
}

export function useConfirm(): Confirm {
  const confirm = useContext(ConfirmContext);
  if (!confirm) throw new Error('useConfirm doit être utilisé sous <ConfirmProvider>.');
  return confirm;
}
