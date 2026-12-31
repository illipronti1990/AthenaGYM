export interface GymIdentity {
  name: string;
  cnpj?: string | null;
  address?: string | null;
}

export interface GymContractData {
  contractNumber?: string | null;
  gym: GymIdentity;
  student: { name: string; cpf?: string | null };
  plan: {
    name: string;
    /** Amount actually charged, discounts included. */
    price: number;
    enrollmentFee?: number;
    durationDays: number;
    fidelityDays?: number;
  };
  startDate: string;
  endDate?: string | null;
  paymentMethod?: string | null;
}

export interface ContractSection {
  heading: string;
  paragraphs: string[];
}

const money = (value: number) =>
  `R$ ${value.toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;

const date = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/');

const cpf = (value?: string | null) => {
  const d = String(value || '').replace(/\D/g, '');
  return d.length === 11 ? d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4') : 'não informado';
};

const PAYMENT_LABELS: Record<string, string> = {
  pix: 'Pix',
  cartao: 'cartão',
  boleto: 'boleto',
  dinheiro: 'dinheiro',
  debito_automatico: 'débito automático',
  outros: 'outra forma combinada na recepção',
};

/** Contract text shown before signing and printed in the PDF. Both must always be the same. */
export function buildGymContract(data: GymContractData): ContractSection[] {
  const { gym, student, plan } = data;
  const fee = Number(plan.enrollmentFee || 0);
  const fidelity = Number(plan.fidelityDays || 0);
  const payment = data.paymentMethod
    ? PAYMENT_LABELS[data.paymentMethod] || data.paymentMethod
    : null;

  return [
    {
      heading: 'Partes',
      paragraphs: [
        `CONTRATADA: ${gym.name}, CNPJ ${gym.cnpj || 'não informado'}${gym.address ? `, ${gym.address}` : ''}.`,
        `ALUNO(A): ${student.name}, CPF ${cpf(student.cpf)}.`,
      ],
    },
    {
      heading: '1. Objeto',
      paragraphs: [
        `Uso das instalações e dos serviços da academia, conforme o plano "${plan.name}", nos dias e horários de funcionamento.`,
      ],
    },
    {
      heading: '2. Prazo',
      paragraphs: [
        `Início em ${date(data.startDate)}${data.endDate ? ` e término em ${date(data.endDate)}` : ''} (${plan.durationDays} dias).`,
        fidelity > 0
          ? `Este plano tem fidelidade de ${fidelity} dias.`
          : 'Este plano não tem período de fidelidade.',
      ],
    },
    {
      heading: '3. Valor e pagamento',
      paragraphs: [
        `Valor do plano: ${money(plan.price)}${payment ? `, com pagamento por ${payment}` : ''}.`,
        ...(fee > 0 ? [`Taxa de matrícula: ${money(fee)}.`] : []),
        'Em caso de atraso, o acesso pode ser suspenso até a regularização, após aviso ao aluno.',
      ],
    },
    {
      heading: '4. Cancelamento',
      paragraphs: [
        'O aluno pode cancelar a qualquer momento, por escrito ou na recepção.',
        'Se a contratação ocorreu fora da academia (internet, telefone ou similar), o aluno pode desistir em até 7 dias, com devolução integral do valor pago (art. 49 do Código de Defesa do Consumidor).',
        ...(fidelity > 0
          ? ['No cancelamento antes do fim da fidelidade, pode ser cobrada multa de até 10% do valor restante do período.']
          : ['Não há multa por cancelamento.']),
      ],
    },
    {
      heading: '5. Saúde',
      paragraphs: [
        'O aluno declara estar apto para a prática de atividade física e se compromete a informar lesões, doenças, gravidez ou uso de medicamentos que exijam cuidado.',
        'O aluno deve seguir a orientação dos profissionais e interromper o exercício se sentir dor ou mal-estar.',
      ],
    },
    {
      heading: '6. Regras de uso',
      paragraphs: [
        'O acesso é pessoal e intransferível. O aluno deve usar roupa e calçado adequados, zelar pelos equipamentos e respeitar os demais.',
        'O aluno responde pelos danos que causar por mau uso.',
      ],
    },
    {
      heading: '7. Dados pessoais',
      paragraphs: [
        'Os dados do aluno são usados para matrícula, cobrança, controle de acesso e acompanhamento dos treinos, conforme a Lei nº 13.709/2018 (LGPD). O aluno pode pedir acesso, correção ou exclusão, respeitados os prazos legais de guarda.',
      ],
    },
    {
      heading: '8. Disposições finais',
      paragraphs: [
        'Menores de 18 anos devem ter a matrícula autorizada e assinada pelo responsável legal.',
        'Fica eleito o foro do domicílio do aluno para resolver questões deste contrato.',
      ],
    },
  ];
}
