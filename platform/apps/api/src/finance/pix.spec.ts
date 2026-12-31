import { buildPixCode, parsePixKey } from '@movvo/shared';
import { createAccount } from './finance-accounts';
import { createPix } from './finance-payments';
import { AsaasPaymentProvider } from './payments/payment-provider';

describe('Pix key', () => {
  it.each([
    ['Financeiro@Box.com.br', 'email', 'financeiro@box.com.br'],
    ['529.982.247-25', 'cpf', '52998224725'],
    ['11.222.333/0001-81', 'cnpj', '11222333000181'],
    ['12.ABC.345/01DE-35', 'cnpj', '12ABC34501DE35'],
    ['(11) 91234-5678', 'phone', '+5511912345678'],
    ['11 91234-5678', 'phone', '+5511912345678'],
    ['+55 11 91234-5678', 'phone', '+5511912345678'],
    ['123E4567-E12B-12D1-A456-426655440000', 'random', '123e4567-e12b-12d1-a456-426655440000'],
  ])('%s is %s', (input, type, key) => {
    expect(parsePixKey(input)).toEqual({ type, key });
  });

  it.each(['', '123', '529.982.247-26', '52998224726', '11912345678', '11.222.333/0001-82', 'nome@', '+1 555 0100'])(
    'rejects %s',
    (input) => expect(() => parsePixKey(input)).toThrow(),
  );

  it('asks instead of guessing when digits fit both CPF and phone', () => {
    // 11 digits with a valid CPF checksum that also look like a São Paulo mobile number.
    const both = '11900000083';
    expect(() => parsePixKey(both)).toThrow(/CPF ou telefone/);
    expect(parsePixKey('119.000.000-83').type).toBe('cpf');
    expect(parsePixKey('+55' + both).type).toBe('phone');
  });
});

describe('Pix code', () => {
  it('matches the Central Bank manual example', () => {
    expect(
      buildPixCode({
        key: '123e4567-e12b-12d1-a456-426655440000',
        amount: 1,
        merchantName: 'Fulano de Tal',
        merchantCity: 'BRASILIA',
        reference: '***',
      }).replace('54041.00', ''),
    ).toContain(
      '00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913FULANO DE TAL6008BRASILIA62070503***6304',
    );
  });

  it('keeps names within the limits and without accents', () => {
    const code = buildPixCode({
      key: 'a@b.co',
      amount: 129.9,
      merchantName: 'Associação de Ginástica & Lutas São João',
      merchantCity: 'São José dos Campos',
      reference: '11111111-2222-3333-4444-555555555555',
    });
    expect(code).toContain('5925ASSOCIACAO DE GINASTICA L');
    expect(code).toContain('6015SAO JOSE DOS CA');
    expect(code).toContain('5406129.90');
    expect(code).toMatch(/6304[0-9A-F]{4}$/);
  });
});

describe('Pix charge', () => {
  const auth = { companyIds: ['c1'], companyId: 'c1' } as never;
  const user = { id: 'u1' } as never;
  const setup = (accounts: unknown[], rec: Record<string, unknown> = {}) => {
    const saved: Record<string, unknown>[] = [];
    const repo = {
      getReceivable: async () => ({
        id: 'r1', companyId: 'c1', unitId: 'un2', status: 'open', amount: 100, discount: 10, addition: 0,
        interest: 0, fine: 0, amountPaid: 0, description: 'Mensalidade', ...rec,
      }),
      listAccounts: async () => accounts,
      getPixMerchant: async () => ({ name: 'Box Teste', city: 'Campinas' }),
      getTransactionByIdempotency: async (key: string) =>
        saved.find((t) => t.idempotency_key === key) || null,
      insertTransaction: async (row: Record<string, unknown>) => {
        saved.push(row);
        return { id: 't' + saved.length, copyPaste: row.copy_paste, qrCode: row.qr_code };
      },
      updateReceivable: async () => undefined,
      insertOutbox: async () => undefined,
      insertAccount: async (row: Record<string, unknown>) => row,
    };
    const rt = { repo, events: { emit: () => undefined }, audit: { log: async () => undefined } } as never;
    return { rt, repo, saved };
  };
  const account = (pixKey: string | null, extra = {}) => ({
    bankName: 'Banco', status: 'active', unitId: 'un1', pixKey, ...extra,
  });

  it('uses the key of the gym, preferring the unit of the charge, and the remaining amount', async () => {
    const { rt, saved } = setup(
      [account('matriz@gym.com'), account('unidade2@gym.com', { unitId: 'un2' })],
      { amountPaid: 40 },
    );
    const tx = await createPix(rt, user, auth, { receivableId: 'r1', gateway: 'stub' });
    expect(tx.copyPaste).toContain('unidade2@gym.com');
    expect(tx.copyPaste).toContain('540550.00');
    expect(tx.qrCode).toMatch(/^data:image\/png;base64,/);
    expect(saved[0].gateway).toBe('pix');
  });

  it('creates a new code when the key changes and reuses it when nothing changed', async () => {
    const accounts = [account('a@gym.com')];
    const { rt, saved } = setup(accounts);
    await createPix(rt, user, auth, { receivableId: 'r1' });
    await createPix(rt, user, auth, { receivableId: 'r1' });
    expect(saved).toHaveLength(1);
    accounts[0] = account('b@gym.com');
    await createPix(rt, user, auth, { receivableId: 'r1' });
    expect(saved).toHaveLength(2);
  });

  it.each([
    ['no key', [account(null)], {}, /Cadastre a chave Pix/],
    ['inactive account', [account('a@gym.com', { status: 'inactive' })], {}, /Cadastre a chave Pix/],
    ['bad key', [account('abc')], {}, /Chave Pix inválida/],
    ['closed charge', [account('a@gym.com')], { status: 'cancelled' }, /não está em aberto/],
  ])('refuses with %s', async (_name, accounts, rec, message) => {
    const { rt } = setup(accounts, rec);
    await expect(createPix(rt, user, auth, { receivableId: 'r1' })).rejects.toThrow(message);
  });

  it('does not save an invalid key', async () => {
    const { rt } = setup([]);
    await expect(createAccount(rt, user, auth, { bankName: 'X', pixKey: '123' })).rejects.toThrow(/inválida/);
  });

  it('refuses Asaas notifications while no token is configured', () => {
    delete process.env.ASAAS_WEBHOOK_TOKEN;
    expect(new AsaasPaymentProvider('').verifySignature({ 'x-movvo-signature': 'x' })).toBe(false);
  });
});
