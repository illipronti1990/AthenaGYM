'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { findSportPreset, SPORT_PRESETS, type Modality } from '@movvo/shared';
import { operationsApi } from '@/modules/operations/services/operationsApi';

export function ModalityForm({ accessToken }: { accessToken: string }) {
  const [items, setItems] = useState<Modality[]>([]);
  const [name, setName] = useState('');
  const [color, setColor] = useState('#C9A227');
  const [presetId, setPresetId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(async (action: () => Promise<Modality[]>) => {
    setBusy(true);
    setError(null);
    try {
      setItems(await action());
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro');
      return false;
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    void run(() => operationsApi.modalities(accessToken));
  }, [accessToken, run]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const ok = await run(async () => {
      await operationsApi.createModality(accessToken, { name, color });
      return operationsApi.modalities(accessToken);
    });
    if (ok) setName('');
  }

  const preset = findSportPreset(presetId);

  return (
    <div className="space-y-6">
      {error ? (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      ) : null}

      <section className="rounded border border-[var(--border)] p-4" data-testid="sport-presets">
        <h2 className="movvo-title text-sm">Modalidades prontas por esporte</h2>
        <p className="mb-3 mt-1 text-sm text-[var(--muted)]">
          Escolha o tipo do seu negócio. Só entra o que ainda não existe, e dá para usar mais de um tipo.
        </p>
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-sm">
            Tipo de negócio
            <select
              className="movvo-input mt-1 block"
              value={presetId}
              onChange={(e) => setPresetId(e.target.value)}
              data-testid="sport-preset-select"
            >
              <option value="">Selecione…</option>
              {SPORT_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="movvo-btn movvo-btn-primary"
            disabled={!preset || busy}
            onClick={() => void run(() => operationsApi.applySportPreset(accessToken, presetId))}
            data-testid="sport-preset-apply"
          >
            Adicionar modalidades
          </button>
        </div>
        {preset ? (
          <p className="mt-3 text-sm">{preset.modalities.map((m) => m.name).join(' · ')}</p>
        ) : null}
      </section>

      <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
        <label className="text-sm">
          Nome
          <input
            className="movvo-input mt-1 block"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        </label>
        <label className="text-sm">
          Cor
          <input
            className="mt-1 block h-10 w-16"
            type="color"
            value={color}
            onChange={(e) => setColor(e.target.value)}
          />
        </label>
        <button className="movvo-btn movvo-btn-primary" disabled={busy}>
          Adicionar
        </button>
      </form>

      <div className="grid gap-2 sm:grid-cols-2" data-testid="modalities-list">
        {items.map((item) => (
          <div key={item.id} className="rounded border border-[var(--border)] p-3">
            <span
              className="mr-2 inline-block h-3 w-3 rounded-full"
              style={{ background: item.color }}
            />
            {item.name}
            <span className="float-right text-xs text-[var(--muted)]">{item.defaultCapacity} vagas</span>
          </div>
        ))}
      </div>
    </div>
  );
}
