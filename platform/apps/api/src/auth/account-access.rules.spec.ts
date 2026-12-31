import type { AuthContext } from '@movvo/shared';
import { AccountAccessService, STUDENT_ROLE_ID } from './account-access.service';

type Row = Record<string, unknown>;

/** Minimal in-memory stand-in for the Supabase admin client. */
function fakeAdmin(tables: Record<string, Row[]>, authUsers: Array<{ id: string; email: string }>) {
  const updateUserById = jest.fn(async () => ({ data: {}, error: null }));
  const from = (table: string) => {
    const rows = (tables[table] ??= []);
    const filters: Array<(r: Row) => boolean> = [];
    let op: { kind: 'update' | 'none'; patch?: Row } = { kind: 'none' };
    const matched = () => rows.filter((r) => filters.every((f) => f(r)));
    const run = () => {
      const hit = matched();
      if (op.kind === 'update') hit.forEach((r) => Object.assign(r, op.patch));
      return hit;
    };
    const q = {
      select: () => q,
      eq: (k: string, v: unknown) => (filters.push((r) => r[k] === v), q),
      is: (k: string, v: unknown) => (filters.push((r) => (r[k] ?? null) === v), q),
      order: () => q,
      limit: () => q,
      update: (patch: Row) => ((op = { kind: 'update', patch }), q),
      gte: (k: string, v: string) => (filters.push((r) => String(r[k]) >= v), q),
      insert: async (row: Row) => (
        rows.push({ id: `row${rows.length}`, attempts: 0, created_at: new Date().toISOString(), ...row }),
        { error: null }
      ),
      upsert: async (row: Row) => {
        const found = row.id ? rows.find((r) => r.id === row.id) : undefined;
        if (found) Object.assign(found, row);
        else rows.push({ ...row });
        return { error: null };
      },
      maybeSingle: async () => ({ data: run()[0] ?? null, error: null }),
      then: (ok: (v: { data: Row[]; error: null }) => unknown) => ok({ data: run(), error: null }),
    };
    return q;
  };
  return {
    from,
    auth: {
      admin: {
        updateUserById,
        createUser: jest.fn(async ({ email }: { email: string }) => {
          if (authUsers.some((u) => u.email === email)) {
            return { data: { user: null }, error: { message: 'already registered' } };
          }
          const user = { id: `new-${email}`, email };
          authUsers.push(user);
          return { data: { user }, error: null };
        }),
        listUsers: jest.fn(async ({ page, perPage }: { page: number; perPage: number }) => ({
          data: { users: authUsers.slice((page - 1) * perPage, page * perPage) },
          error: null,
        })),
      },
    },
  };
}

function setup(tables: Record<string, Row[]> = {}, authUsers: Array<{ id: string; email: string }> = [], devAuth = false) {
  const admin = fakeAdmin(tables, authUsers);
  const mailer = { wrap: (_t: string, html: string) => html, send: jest.fn(async () => undefined) };
  const service = new AccountAccessService(
    { getAdmin: () => admin } as never,
    { log: jest.fn() } as never,
    { get: (k: string) => (k === 'DEV_AUTH_ENABLED' && devAuth ? 'true' : undefined) } as never,
    mailer as never,
  );
  return { service, admin, tables, mailer };
}

const portal = { email: 'ana@x.com', fullName: 'Ana Aluna', companyId: 'c1', unitId: 'u1' };
const ctx = (over: Partial<AuthContext>) =>
  ({ companyId: 'c1', companyIds: ['c1'], permissions: [], roles: [], isSuperAdmin: false, ...over }) as AuthContext;

describe('provisionPortalAccount', () => {
  it('creates account, student role and sends a code to a new person', async () => {
    const { service, tables, mailer } = setup();
    expect(await service.provisionPortalAccount(portal)).toMatchObject({ sent: true });
    expect(tables.profiles[0]).toMatchObject({ company_id: 'c1', must_set_password: true });
    expect(tables.user_roles[0]).toMatchObject({ role_id: STUDENT_ROLE_ID, company_id: 'c1' });
    expect(mailer.send).toHaveBeenCalledTimes(1);
  });

  it('never moves or reactivates an existing profile', async () => {
    const profile = { id: 'p1', email: 'ana@x.com', full_name: 'Ana Gestora', company_id: 'c2', status: 'inactive', must_set_password: false };
    const { service, tables } = setup({ profiles: [{ ...profile }] }, [{ id: 'p1', email: 'ana@x.com' }]);
    await service.provisionPortalAccount(portal);
    expect(tables.profiles[0]).toEqual(profile);
  });

  it('does not reset the password of an existing user, even with dev auth on', async () => {
    const { service, admin } = setup(
      { profiles: [{ id: 'p1', email: 'ana@x.com', company_id: 'c1', must_set_password: false }] },
      [{ id: 'p1', email: 'ana@x.com' }],
      true,
    );
    await service.provisionPortalAccount(portal);
    expect(admin.auth.admin.updateUserById).not.toHaveBeenCalled();
  });

  it('finds an existing auth user beyond the first 200', async () => {
    const many = Array.from({ length: 250 }, (_, i) => ({ id: `u${i}`, email: `u${i}@x.com` }));
    const { service } = setup({}, [...many, { id: 'p1', email: 'ana@x.com' }]);
    expect(await service.provisionPortalAccount(portal)).toMatchObject({ userId: 'p1' });
  });
});

describe('issueAccessCodeForAdmin', () => {
  const actor = { id: 'actor' };
  const reception = ctx({ permissions: ['students.create'] });
  const target = (company_id: string | null) => ({ id: 'p1', email: 'ana@x.com', company_id, must_set_password: false });

  it('lets reception resend a code to a student', async () => {
    const { service, tables } = setup({
      profiles: [target('c1')],
      user_roles: [{ profile_id: 'p1', role_id: STUDENT_ROLE_ID }],
    });
    await expect(service.issueAccessCodeForAdmin(reception, 'ana@x.com', actor)).resolves.toMatchObject({ ok: true });
    expect(tables.profiles[0].must_set_password).toBe(true);
  });

  it('blocks reception from locking out staff', async () => {
    const { service, tables } = setup({
      profiles: [target('c1')],
      user_roles: [{ profile_id: 'p1', role_id: 'admin-role' }],
    });
    await expect(service.issueAccessCodeForAdmin(reception, 'ana@x.com', actor)).rejects.toThrow();
    expect(tables.profiles[0].must_set_password).toBe(false);
  });

  it.each([null, 'c2'])('blocks a target outside the caller company (%s)', async (company) => {
    const { service, tables } = setup({ profiles: [target(company)] });
    const manager = ctx({ permissions: ['users.create'] });
    await expect(service.issueAccessCodeForAdmin(manager, 'ana@x.com', actor)).rejects.toThrow();
    expect(tables.profiles[0].must_set_password).toBe(false);
  });
});

describe('forgot password', () => {
  const active = { id: 'p1', email: 'ana@x.com', company_id: 'c1', status: 'active', must_set_password: false };
  const attempt = (code: string) => ({ email: 'ana@x.com', code, password: 'novaSenha1' });
  const sentCode = (mailer: { send: jest.Mock }) =>
    String((mailer.send.mock.calls[0] as unknown as [{ html: string }])[0].html.match(/>(\d{6})</)?.[1]);
  const wrong = (code: string) => (code === '111111' ? '222222' : '111111');

  it('emails a code, keeps the account usable and sets the new password', async () => {
    const { service, admin, tables, mailer } = setup({ profiles: [{ ...active }] });
    await service.requestAccessCode(' Ana@X.com ');
    expect(tables.profiles[0].must_set_password).toBe(false);
    await service.verifyAccessCode(attempt(sentCode(mailer)));
    expect(admin.auth.admin.updateUserById).toHaveBeenCalledWith('p1', { password: 'novaSenha1' });
    await expect(service.verifyAccessCode(attempt(sentCode(mailer)))).rejects.toThrow();
  });

  it.each([
    ['unknown', []],
    ['inactive', [{ ...active, status: 'inactive' }]],
    ['deleted', [{ ...active, deleted_at: '2026-01-01' }]],
  ])('answers the same and sends nothing for an %s account', async (_name, profiles) => {
    const { service, mailer } = setup({ profiles });
    await expect(service.requestAccessCode('ana@x.com')).resolves.toEqual({ ok: true });
    expect(mailer.send).not.toHaveBeenCalled();
  });

  it('refuses a valid code once the account is deactivated', async () => {
    const { service, admin, tables, mailer } = setup({ profiles: [{ ...active }] });
    await service.requestAccessCode('ana@x.com');
    tables.profiles[0].status = 'inactive';
    await expect(service.verifyAccessCode(attempt(sentCode(mailer)))).rejects.toThrow();
    expect(admin.auth.admin.updateUserById).not.toHaveBeenCalled();
  });

  it('waits a minute between codes and stops after five a day', async () => {
    const { service, tables, mailer } = setup({ profiles: [{ ...active }] });
    await service.requestAccessCode('ana@x.com');
    await service.requestAccessCode('ana@x.com');
    expect(mailer.send).toHaveBeenCalledTimes(1);
    for (let i = 0; i < 8; i += 1) {
      tables.access_codes.forEach((r) => (r.created_at = new Date(Date.now() - 120_000).toISOString()));
      await service.requestAccessCode('ana@x.com');
    }
    expect(mailer.send).toHaveBeenCalledTimes(5);
  });

  it('blocks the code after five wrong guesses, even sent in parallel', async () => {
    const { service, admin, mailer } = setup({ profiles: [{ ...active }] });
    await service.requestAccessCode('ana@x.com');
    const code = sentCode(mailer);
    const parallel = await Promise.allSettled(
      Array.from({ length: 20 }, () => service.verifyAccessCode(attempt(wrong(code)))),
    );
    expect(parallel.filter((r) => r.status === 'rejected' && /inválido/.test(r.reason.message))).toHaveLength(1);
    for (let i = 0; i < 4; i += 1) {
      await expect(service.verifyAccessCode(attempt(wrong(code)))).rejects.toThrow();
    }
    await expect(service.verifyAccessCode(attempt(code))).rejects.toThrow();
    expect(admin.auth.admin.updateUserById).not.toHaveBeenCalled();
  });
});
