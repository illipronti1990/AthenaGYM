export type IntegrationStatus = 'available' | 'soon';

export type MarketingIntegration = {
  id: string;
  name: string;
  status: IntegrationStatus;
  blurb: string;
};

/** Mark as available only what works with a real provider; the other adapters in the code are simulations. */
export const MARKETING_INTEGRATIONS: MarketingIntegration[] = [
  { id: 'pix', name: 'Pix', status: 'available', blurb: 'QR Code e copia e cola direto na sua conta.' },
  { id: 'email', name: 'E-mail', status: 'available', blurb: 'Contrato e acesso do aluno por e-mail.' },
  { id: 'api', name: 'API pública', status: 'available', blurb: 'Conecte outros sistemas ao Movvo.' },
  { id: 'wellhub', name: 'Wellhub', status: 'soon', blurb: 'Check-in e elegibilidade.' },
  { id: 'totalpass', name: 'TotalPass', status: 'soon', blurb: 'Validação operacional.' },
  { id: 'mercadopago', name: 'Mercado Pago', status: 'soon', blurb: 'Cobranças e recorrência.' },
  { id: 'asaas', name: 'Asaas', status: 'soon', blurb: 'Baixa automática, boletos e assinaturas.' },
  { id: 'whatsapp', name: 'WhatsApp', status: 'soon', blurb: 'Comunicação com alunos.' },
  { id: 'gcal', name: 'Google Calendar', status: 'soon', blurb: 'Sincronização de agenda.' },
  { id: 'omie', name: 'Omie', status: 'soon', blurb: 'Contabilidade e ERP.' },
  { id: 'contaazul', name: 'Conta Azul', status: 'soon', blurb: 'Gestão financeira.' },
  { id: 'controlid', name: 'Control iD', status: 'soon', blurb: 'Controle de acesso.' },
];
