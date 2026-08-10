'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useUiPreferences } from '@/hooks/useUiPreferences';

const STEPS = [
  {
    title: 'Bem-vindo ao Movvo ERP!',
    body: 'Veja em segundos como operar a academia: dashboard, equipe, alunos, financeiro e check-in.',
    href: '/app',
    image: '/tour/welcome.svg',
    imageAlt: 'Exemplo do dashboard Movvo com KPIs e gráfico',
  },
  {
    title: '1. Cadastre sua academia',
    body: 'Confirme empresa, CNPJ e unidades em Configurações — base limpa para toda a operação.',
    href: '/app/settings',
    image: '/tour/settings.svg',
    imageAlt: 'Exemplo da tela de configurações da academia',
  },
  {
    title: '2. Adicione seus professores',
    body: 'Convide a equipe, organize agendas e acompanhe quem está ativo na unidade.',
    href: '/app/trainers',
    image: '/tour/trainers.svg',
    imageAlt: 'Exemplo da lista de professores',
  },
  {
    title: '3. Cadastre seus alunos',
    body: 'Crie fichas, busque por CPF e avance para matrícula em poucos cliques.',
    href: '/app/alunos',
    image: '/tour/students.svg',
    imageAlt: 'Exemplo do cadastro e lista de alunos',
  },
  {
    title: '4. Configure o financeiro',
    body: 'Receba mensalidades, veja atrasos e mantenha o caixa sob controle.',
    href: '/app/financeiro/receber',
    image: '/tour/finance.svg',
    imageAlt: 'Exemplo da tela de recebíveis financeiros',
  },
  {
    title: '5. Realize o primeiro check-in',
    body: 'Na recepção, libere o acesso e acompanhe a ocupação em tempo real.',
    href: '/app/acesso',
    image: '/tour/checkin.svg',
    imageAlt: 'Exemplo do check-in e presença na academia',
  },
] as const;

export function ProductTour() {
  const { prefs, setPrefs } = useUiPreferences();
  const [step, setStep] = useState(0);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!prefs.tourCompletedV2) setOpen(true);
  }, [prefs.tourCompletedV2]);

  useEffect(() => {
    const onRestart = () => {
      setPrefs({ tourCompletedV2: false });
      setStep(0);
      setOpen(true);
    };
    window.addEventListener('movvo:restart-tour', onRestart);
    return () => window.removeEventListener('movvo:restart-tour', onRestart);
  }, [setPrefs]);

  if (!open) return null;

  const current = STEPS[step];
  const isLast = step >= STEPS.length - 1;

  function finish() {
    setPrefs({ tourCompletedV2: true });
    setOpen(false);
  }

  return (
    <div
      className="movvo-tour-overlay"
      data-testid="product-tour"
      role="dialog"
      aria-modal="true"
      aria-label="Tour guiado Movvo"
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
            Tour · passo {step + 1} de {STEPS.length}
          </p>
          <div className="movvo-tour-dots" aria-hidden>
            {STEPS.map((_, i) => (
              <span key={STEPS[i].href + i} className={i === step ? 'is-active' : undefined} />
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
