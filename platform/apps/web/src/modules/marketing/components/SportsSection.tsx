import { SPORT_PRESETS } from '@movvo/shared';

export function SportsSection() {
  return (
    <section id="esportes" className="movvo-mkt-section movvo-mkt-section-alt" data-testid="sports">
      <div className="movvo-mkt-container">
        <header className="movvo-mkt-section-head">
          <p className="movvo-mkt-kicker">Para todo esporte</p>
          <h2 className="movvo-mkt-h2">Do tatame à piscina, no mesmo sistema</h2>
          <p className="movvo-mkt-lead">
            Escolha o tipo do seu negócio e comece com as modalidades prontas. Depois é só ajustar turmas,
            vagas, professores e planos.
          </p>
        </header>
        <div className="movvo-mkt-diffs">
          {SPORT_PRESETS.map((sport) => (
            <article key={sport.id} className="movvo-mkt-diff" data-testid={`sport-${sport.id}`}>
              <h3>{sport.label}</h3>
              <p>{sport.modalities.map((m) => m.name).join(', ')}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
