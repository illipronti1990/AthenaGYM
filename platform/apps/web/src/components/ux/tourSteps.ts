import {
  isProfessorOnly,
  isReceptionOnly,
  isStudentOnly,
} from '@/config/navAccess';

export type TourStep = {
  title: string;
  body: string;
  href: string;
  image: string;
  imageAlt: string;
};

export type TourAudience = 'admin' | 'reception' | 'trainer' | 'student';

const ADMIN_STEPS: TourStep[] = [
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
    href: '/app/acesso/checkin',
    image: '/tour/checkin.svg',
    imageAlt: 'Exemplo do check-in e presença na academia',
  },
];

const TRAINER_STEPS: TourStep[] = [
  {
    title: 'Bem-vindo, professor!',
    body: 'Este é o seu espaço: agenda do dia, alunos sob tutela, fichas de treino e avaliações.',
    href: '/app/treinos/professor',
    image: '/tour/trainerHome.svg',
    imageAlt: 'Exemplo da home do professor com agenda e KPIs',
  },
  {
    title: '1. Veja sua agenda',
    body: 'Confira aulas e avaliações do dia para organizar o atendimento.',
    href: '/app/agenda',
    image: '/tour/trainerAgenda.svg',
    imageAlt: 'Exemplo da agenda semanal do professor',
  },
  {
    title: '2. Monte fichas de treino',
    body: 'Crie e atualize treinos personalizados para cada aluno.',
    href: '/app/treinos',
    image: '/tour/trainerWorkouts.svg',
    imageAlt: 'Exemplo das fichas de treino do professor',
  },
  {
    title: '3. Acompanhe seus alunos',
    body: 'Veja evolução, próximas avaliações e quem treinou hoje.',
    href: '/app/alunos',
    image: '/tour/trainerStudents.svg',
    imageAlt: 'Exemplo da lista de alunos do professor',
  },
  {
    title: '4. Registre avaliações',
    body: 'Lance avaliações físicas e acompanhe o progresso ao longo do tempo.',
    href: '/app/treinos/avaliacoes',
    image: '/tour/studentEvolution.svg',
    imageAlt: 'Exemplo de evolução e avaliações',
  },
];

const STUDENT_STEPS: TourStep[] = [
  {
    title: 'Bem-vindo ao seu portal!',
    body: 'Aqui você encontra treinos, evolução, agenda de aulas e a comunidade da academia.',
    href: '/app/portal',
    image: '/tour/studentHome.svg',
    imageAlt: 'Exemplo do portal do aluno',
  },
  {
    title: '1. Seu treino',
    body: 'Abra a ficha atual, veja os exercícios e marque a sessão como concluída.',
    href: '/app/portal/treinos',
    image: '/tour/studentWorkout.svg',
    imageAlt: 'Exemplo da ficha de treino do aluno',
  },
  {
    title: '2. Sua evolução',
    body: 'Acompanhe peso, % de gordura e o histórico de avaliações.',
    href: '/app/portal/evolucao',
    image: '/tour/studentEvolution.svg',
    imageAlt: 'Exemplo da evolução do aluno',
  },
  {
    title: '3. Sua agenda',
    body: 'Reserve aulas coletivas e veja os horários confirmados.',
    href: '/app/portal/agenda',
    image: '/tour/studentAgenda.svg',
    imageAlt: 'Exemplo da agenda de aulas do aluno',
  },
  {
    title: '4. Indique um amigo',
    body: 'Compartilhe a academia e acompanhe indicações na comunidade.',
    href: '/app/portal/indicacao',
    image: '/tour/studentHome.svg',
    imageAlt: 'Exemplo do portal com atalhos de comunidade',
  },
];

const RECEPTION_STEPS: TourStep[] = [
  {
    title: 'Bem-vindo à recepção!',
    body: 'Seu foco é operação do dia: check-in, alunos, matrículas e agenda — sem financeiro nem treinos.',
    href: '/app/acesso/checkin',
    image: '/tour/receptionHome.svg',
    imageAlt: 'Exemplo da operação da recepção',
  },
  {
    title: '1. Check-in rápido',
    body: 'Busque por nome, CPF ou QR e libere o acesso na hora.',
    href: '/app/acesso/checkin',
    image: '/tour/checkin.svg',
    imageAlt: 'Exemplo da tela de check-in',
  },
  {
    title: '2. Cadastre e atenda alunos',
    body: 'Consulte fichas, atualize dados e resolva pendências na recepção.',
    href: '/app/alunos',
    image: '/tour/receptionStudents.svg',
    imageAlt: 'Exemplo do atendimento de alunos na recepção',
  },
  {
    title: '3. Matrícula rápida',
    body: 'Feche planos e matrículas sem sair do fluxo de atendimento. Planos e Comercial ficam só para consulta.',
    href: '/app/matriculas/nova',
    image: '/tour/receptionEnroll.svg',
    imageAlt: 'Exemplo da matrícula rápida',
  },
  {
    title: '4. Solicite compras',
    body: 'Peça reposição no estoque; o admin aprova e efetua a compra.',
    href: '/app/estoque/compras',
    image: '/tour/receptionHome.svg',
    imageAlt: 'Exemplo de solicitação de compras',
  },
];

export function resolveTourAudience(roles: string[]): TourAudience {
  if (isStudentOnly(roles)) return 'student';
  if (isProfessorOnly(roles)) return 'trainer';
  if (isReceptionOnly(roles)) return 'reception';
  return 'admin';
}

export function tourStepsForAudience(audience: TourAudience): TourStep[] {
  switch (audience) {
    case 'student':
      return STUDENT_STEPS;
    case 'trainer':
      return TRAINER_STEPS;
    case 'reception':
      return RECEPTION_STEPS;
    default:
      return ADMIN_STEPS;
  }
}

export function tourAudienceLabel(audience: TourAudience): string {
  switch (audience) {
    case 'student':
      return 'Aluno';
    case 'trainer':
      return 'Professor';
    case 'reception':
      return 'Recepção';
    default:
      return 'Gestão';
  }
}

export function tourProfileKey(userId: string | undefined | null, audience: TourAudience): string {
  return `${userId || 'anon'}:${audience}`;
}
