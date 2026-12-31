export interface SportPreset {
  id: string;
  label: string;
  /** Starting point only: every gym can rename, recolor or add modalities later. */
  modalities: { name: string; slug: string; color: string; capacity: number }[];
}

const m = (name: string, slug: string, color: string, capacity: number) => ({ name, slug, color, capacity });

export const SPORT_PRESETS: SportPreset[] = [
  {
    id: 'academia',
    label: 'Academia / musculação',
    modalities: [
      m('Musculação', 'musculacao', '#0f766e', 40),
      m('Funcional', 'funcional', '#0369a1', 20),
      m('Spinning', 'spinning', '#ea580c', 20),
      m('HIIT', 'hiit', '#dc2626', 18),
      m('Alongamento', 'alongamento', '#65a30d', 25),
    ],
  },
  {
    id: 'crossfit',
    label: 'Box de crossfit / treino funcional',
    modalities: [
      m('WOD', 'wod', '#b45309', 16),
      m('Iniciantes (On-ramp)', 'on-ramp', '#0369a1', 10),
      m('Levantamento olímpico (LPO)', 'lpo', '#7c3aed', 10),
      m('Ginástica no box', 'gymnastics', '#db2777', 12),
      m('Open box', 'open-box', '#475569', 20),
    ],
  },
  {
    id: 'lutas',
    label: 'Lutas e artes marciais',
    modalities: [
      m('Jiu-jitsu', 'jiu-jitsu', '#1d4ed8', 24),
      m('Jiu-jitsu infantil', 'jiu-jitsu-infantil', '#0891b2', 16),
      m('Muay thai', 'muay-thai', '#dc2626', 20),
      m('Boxe', 'boxe', '#b45309', 20),
      m('Judô', 'judo', '#0f766e', 24),
      m('MMA', 'mma', '#475569', 16),
    ],
  },
  {
    id: 'ginastica',
    label: 'Ginástica e escola infantil',
    modalities: [
      m('Ginástica artística', 'ginastica-artistica', '#db2777', 12),
      m('Ginástica rítmica', 'ginastica-ritmica', '#7c3aed', 12),
      m('Baby gym', 'baby-gym', '#ea580c', 8),
      m('Trampolim', 'trampolim', '#0369a1', 10),
    ],
  },
  {
    id: 'pilates-yoga',
    label: 'Estúdio de pilates e yoga',
    modalities: [
      m('Pilates aparelhos', 'pilates-aparelhos', '#7c3aed', 4),
      m('Pilates solo', 'pilates-solo', '#0891b2', 10),
      m('Yoga', 'yoga', '#15803d', 15),
      m('Meditação', 'meditacao', '#475569', 15),
    ],
  },
  {
    id: 'danca',
    label: 'Escola de dança',
    modalities: [
      m('Ballet', 'ballet', '#db2777', 14),
      m('Jazz', 'jazz', '#7c3aed', 16),
      m('Danças urbanas', 'dancas-urbanas', '#ea580c', 20),
      m('Dança de salão', 'danca-de-salao', '#dc2626', 20),
    ],
  },
  {
    id: 'aquaticos',
    label: 'Natação e esportes aquáticos',
    modalities: [
      m('Natação adulto', 'natacao-adulto', '#0369a1', 10),
      m('Natação infantil', 'natacao-infantil', '#0891b2', 8),
      m('Natação para bebês', 'natacao-bebes', '#ea580c', 6),
      m('Hidroginástica', 'hidroginastica', '#0f766e', 20),
    ],
  },
  {
    id: 'quadra',
    label: 'Quadra, areia e escolinha',
    modalities: [
      m('Futebol', 'futebol', '#15803d', 22),
      m('Futsal', 'futsal', '#0369a1', 14),
      m('Vôlei', 'volei', '#ea580c', 14),
      m('Beach tennis', 'beach-tennis', '#b45309', 8),
      m('Tênis', 'tenis', '#65a30d', 4),
    ],
  },
];

export const findSportPreset = (id: string) => SPORT_PRESETS.find((p) => p.id === id);
