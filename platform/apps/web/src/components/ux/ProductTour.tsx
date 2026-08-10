'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useUiPreferences } from '@/hooks/useUiPreferences';
import { useAuthNav } from '@/components/auth/AuthNavProvider';
import {
  resolveTourAudience,
  tourAudienceLabel,
  tourStepsForAudience,
} from '@/components/ux/tourSteps';

export function ProductTour() {
  const { prefs, setPrefs } = useUiPreferences();
  const { loading: authLoading, auth } = useAuthNav();
  const [step, setStep] = useState(0);
  const [open, setOpen] = useState(false);

  const audience = useMemo(() => resolveTourAudience(auth.roles), [auth.roles]);
  const steps = useMemo(() => tourStepsForAudience(audience), [audience]);

  useEffect(() => {
    if (authLoading) return;
    if (!prefs.tourCompletedV3) {
      setStep(0);
      setOpen(true);
    }
  }, [authLoading, prefs.tourCompletedV3, audience]);

  useEffect(() => {
    const onRestart = () => {
      setPrefs({ tourCompletedV3: false });
      setStep(0);
      setOpen(true);
    };
    window.addEventListener('movvo:restart-tour', onRestart);
    return () => window.removeEventListener('movvo:restart-tour', onRestart);
  }, [setPrefs]);

  if (authLoading || !open || !steps.length) return null;

  const current = steps[Math.min(step, steps.length - 1)];
  const isLast = step >= steps.length - 1;

  function finish() {
    setPrefs({ tourCompletedV3: true });
    setOpen(false);
  }

  return (
    <div
      className="movvo-tour-overlay"
      data-testid="product-tour"
      data-tour-audience={audience}
      role="dialog"
      aria-modal="true"
      aria-label={`Tour guiado Movvo · ${tourAudienceLabel(audience)}`}
    >
      <div className="movvo-tour-card movvo-tour-card-rich">
        <div className="movvo-tour-media">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={current.image}
            alt={current.imageAlt}
            width={960}
            height={560}
            className="movvo-tour-image"
          />
        </div>
        <div className="movvo-tour-copy">
          <p className="movvo-tour-kicker">
            Tour {tourAudienceLabel(audience)} · passo {step + 1} de {steps.length}
          </p>
          <div className="movvo-tour-dots" aria-hidden>
            {steps.map((s, i) => (
              <span key={`${s.href}-${i}`} className={i === step ? 'is-active' : undefined} />
            ))}
          </div>
          <h2 className="movvo-title text-xl">{current.title}</h2>
          <p className="text-sm text-[var(--muted)] mt-2">{current.body}</p>
          <div className="mt-4 flex flex-wrap gap-2 justify-between">
            <button
              type="button"
              className="movvo-btn movvo-btn-secondary text-sm"
              onClick={finish}
              data-testid="tour-skip"
            >
              Pular tour
            </button>
            <div className="flex gap-2">
              {step > 0 ? (
                <button
                  type="button"
                  className="movvo-btn movvo-btn-secondary text-sm"
                  onClick={() => setStep((s) => Math.max(0, s - 1))}
                >
                  Voltar
                </button>
              ) : null}
              <Link
                href={current.href}
                className="movvo-btn movvo-btn-secondary text-sm"
                onClick={() => (isLast ? finish() : setStep((s) => s + 1))}
              >
                Abrir tela
              </Link>
              {isLast ? (
                <button
                  type="button"
                  className="movvo-btn movvo-btn-primary text-sm"
                  onClick={finish}
                  data-testid="tour-finish"
                >
                  Concluir
                </button>
              ) : (
                <button
                  type="button"
                  className="movvo-btn movvo-btn-primary text-sm"
                  onClick={() => setStep((s) => s + 1)}
                  data-testid="tour-next"
                >
                  Próximo
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
