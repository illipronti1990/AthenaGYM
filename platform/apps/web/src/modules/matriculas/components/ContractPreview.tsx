'use client';

import { buildGymContract, type GymContractData } from '@movvo/shared';

/** Shows the exact clauses that go into the signed PDF. */
export function ContractPreview({ data }: { data: GymContractData }) {
  return (
    <div
      className="max-h-96 overflow-y-auto rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 text-sm leading-relaxed"
      data-testid="contract-preview"
      tabIndex={0}
      role="region"
      aria-label="Texto do contrato"
    >
      <h3 className="movvo-title mb-3 text-lg text-[var(--gold)]">Contrato de Matrícula</h3>
      {buildGymContract(data).map((section) => (
        <section key={section.heading} className="mb-3">
          <h4 className="font-semibold">{section.heading}</h4>
          {section.paragraphs.map((p) => (
            <p key={p} className="mt-1">
              {p}
            </p>
          ))}
        </section>
      ))}
    </div>
  );
}
