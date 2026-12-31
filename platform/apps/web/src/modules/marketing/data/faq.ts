export type FaqItem = {
  id: string;
  question: string;
  answer: string;
};

export const MARKETING_FAQ: FaqItem[] = [
  {
    id: 'esportes',
    question: 'Serve para o meu esporte?',
    answer:
      'Sim. O Movvo atende academias, boxes de crossfit, lutas, ginástica, pilates, dança, natação e quadras. Você escolhe o tipo de negócio e recebe as modalidades prontas para ajustar.',
  },
  {
    id: 'pix',
    question: 'Como recebo dos alunos?',
    answer:
      'Você cadastra a sua chave Pix e o dinheiro cai direto na sua conta, sem passar pela Movvo. A confirmação do pagamento é feita na recepção; a baixa automática chega em breve.',
  },
  {
    id: 'como-funciona',
    question: 'Como funciona?',
    answer:
      'A Movvo é 100% cloud. Você acessa pelo navegador, configura o seu negócio e começa a operar alunos, financeiro, agenda e demais módulos sem instalar nada.',
  },
  {
    id: 'fidelidade',
    question: 'Existe fidelidade?',
    answer:
      'Os planos comerciais são flexíveis. Na demonstração alinhamos o modelo ideal para o porte do seu negócio, sem surpresas.',
  },
  {
    id: 'aplicativo',
    question: 'Tem aplicativo?',
    answer:
      'Hoje o aluno usa o portal pelo navegador do celular, com treinos, agenda e evolução. O aplicativo próprio está em desenvolvimento.',
  },
  {
    id: 'wellhub',
    question: 'Integra com Wellhub?',
    answer:
      'Ainda não. A integração com Wellhub e TotalPass está em desenvolvimento.',
  },
  {
    id: 'multiunidade',
    question: 'É multiunidade?',
    answer:
      'Sim. Os planos Pro e Enterprise suportam multiunidade e, no Enterprise, redes com white-label.',
  },
  {
    id: 'migracao',
    question: 'Como funciona a migração?',
    answer:
      'Nossa equipe orienta a importação de alunos, planos e históricos essenciais. Agende uma demonstração para mapear o seu cenário.',
  },
];
