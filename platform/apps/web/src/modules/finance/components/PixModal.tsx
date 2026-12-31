'use client';

import { useEffect, useState } from 'react';
import type { PaymentTransaction, Receivable } from '@movvo/shared';
import { Button, Modal } from '@movvo/ui';
import { useToast } from '@/components/ui/Toast';
import { financeApi } from '../services/financeApi';

type Props = {
  accessToken: string;
  receivable: Receivable | null;
  onClose: () => void;
  /** Called when the desk confirms that the money arrived. */
  onPaid: (receivable: Receivable) => void;
};

export function PixModal({ accessToken, receivable, onClose, onPaid }: Props) {
  const { push } = useToast();
  const [charge, setCharge] = useState<PaymentTransaction | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setCharge(null);
    setError(null);
    if (!receivable) return;
    let current = true;
    financeApi
      .pix(accessToken, receivable.id)
      .then((tx) => current && setCharge(tx))
      .catch((e) => current && setError(e instanceof Error ? e.message : 'Não foi possível gerar o Pix'));
    return () => {
      current = false;
    };
  }, [accessToken, receivable]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(charge?.copyPaste || '');
      push('Código Pix copiado.');
    } catch {
      push('Não foi possível copiar. Selecione o código e copie manualmente.', 'error');
    }
  }

  return (
    <Modal open={!!receivable} title="Cobrar por Pix" onClose={onClose}>
      {error ? (
        <p role="alert" className="text-sm text-red-600" data-testid="pix-error">
          {error}
        </p>
      ) : !charge ? (
        <p className="text-sm text-[var(--muted)]">Gerando código…</p>
      ) : (
        <div className="grid gap-3" data-testid="pix-modal">
          <p className="text-sm text-[var(--muted)]">
            {receivable?.description} ·{' '}
            <strong>
              {charge.amount.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
            </strong>
          </p>
          {charge.qrCode?.startsWith('data:image') ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={charge.qrCode}
              alt="QR Code do Pix"
              width={240}
              height={240}
              className="mx-auto rounded bg-white p-2"
            />
          ) : null}
          <label className="block text-sm">
            <span className="movvo-label">Pix copia e cola</span>
            <textarea
              readOnly
              rows={3}
              value={charge.copyPaste || ''}
              onFocus={(e) => e.target.select()}
              className="movvo-input mt-1 break-all font-mono text-xs"
              data-testid="pix-code"
            />
          </label>
          <p className="text-xs text-[var(--muted)]">
            O valor cai direto na conta da academia. Confira no extrato do banco antes de confirmar: o
            sistema ainda não recebe o aviso do banco.
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => void copy()}>
              Copiar código
            </Button>
            <Button type="button" onClick={() => receivable && onPaid(receivable)}>
              Já recebi
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
