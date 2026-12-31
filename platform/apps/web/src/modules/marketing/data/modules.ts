import type { LucideIcon } from 'lucide-react';
import {
  Users,
  Wallet,
  CalendarDays,
  Dumbbell,
  Handshake,
  ScanLine,
  Activity,
  QrCode,
  BarChart3,
  Sparkles,
  Package,
  ShoppingCart,
} from 'lucide-react';

export type MarketingModule = {
  id: string;
  title: string;
  description: string;
  icon: LucideIcon;
};

export const MARKETING_MODULES: MarketingModule[] = [
  {
    id: 'alunos',
    title: 'Gestão de Alunos',
    description: 'Cadastro, matrículas, status e histórico completo em um só lugar.',
    icon: Users,
  },
  {
    id: 'financeiro',
    title: 'Financeiro',
    description: 'Mensalidades, inadimplência, caixa e conciliação com clareza.',
    icon: Wallet,
  },
  {
    id: 'agenda',
    title: 'Agenda',
    description: 'Turmas, modalidades, vagas e ocupação em tempo real.',
    icon: CalendarDays,
  },
  {
    id: 'treinos',
    title: 'Treinos',
    description: 'Prescrições, templates e acompanhamento da evolução.',
    icon: Dumbbell,
  },
  {
    id: 'crm',
    title: 'CRM',
    description: 'Pipeline comercial, leads e recuperação de alunos.',
    icon: Handshake,
  },
  {
    id: 'checkin',
    title: 'Check-in',
    description: 'Acesso rápido por QR Code e controle de presença.',
    icon: ScanLine,
  },
  {
    id: 'modalidades',
    title: 'Modalidades',
    description: 'Musculação, crossfit, lutas, dança, natação e o que mais você oferecer.',
    icon: Activity,
  },
  {
    id: 'pix',
    title: 'Cobrança por Pix',
    description: 'QR Code com a sua chave: o dinheiro cai direto na sua conta.',
    icon: QrCode,
  },
  {
    id: 'bi',
    title: 'BI',
    description: 'KPIs, gráficos e visão executiva para decisões rápidas.',
    icon: BarChart3,
  },
  {
    id: 'ai',
    title: 'Movvo AI',
    description: 'Assistente inteligente para a gestão e a operação do dia.',
    icon: Sparkles,
  },
  {
    id: 'estoque',
    title: 'Estoque',
    description: 'Produtos, movimentações e alertas de reposição.',
    icon: Package,
  },
  {
    id: 'pdv',
    title: 'PDV',
    description: 'Vendas no balcão com integração ao financeiro.',
    icon: ShoppingCart,
  },
];
