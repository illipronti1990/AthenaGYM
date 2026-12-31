import { WorkerSecretGuard } from '../security/worker-secret.guard';
import { addMonths, nextRenewalDate, renewDueSubscriptions } from './finance-renewals';

const sub = {
  id: 's1', companyId: 'c1', unitId: null, studentId: 'st1', planId: 'p1', enrollmentId: 'e1',
  contractId: 'k1', gateway: 'stub', recurrence: 'monthly', nextDueDate: '2026-12-01', amount: 100,
  status: 'active', createdAt: '',
};
const plans: Record<string, Record<string, unknown>> = {
  p1: { name: 'Mensal', price: 100, duration_days: 30 },
  p2: { name: 'Black', price: 180, duration_days: 30 },
};

function setup(context: Record<string, unknown> = {}) {
  let due: string | null = sub.nextDueDate;
  const repo = {
    dueSubscriptions: jest.fn(async () => [sub]),
    getRenewalContext: jest.fn(async () => ({
      studentStatus: 'active',
      enrollment: { status: 'active', planId: 'p1', monthlyFee: 100 },
      ...context,
    })),
    getPlan: jest.fn(async (id: string) => plans[id]),
    claimSubscriptionRenewal: jest.fn(async (s: typeof sub, patch: Record<string, unknown>) => {
      if (due !== s.nextDueDate) return false;
      due = String(patch.next_due_date);
      return true;
    }),
    updateSubscription: jest.fn(async (_id: string, patch: Record<string, unknown>) => {
      due = String(patch.next_due_date);
    }),
    insertReceivable: jest.fn(async (_row: Record<string, unknown>) => ({ id: 'r1' })),
    insertOutbox: jest.fn(async () => undefined),
  };
  const run = () =>
    renewDueSubscriptions({ repo, events: { emit: jest.fn() } } as never, null, '2026-12-31');
  return { repo, run, due: () => due };
}

describe('renewDueSubscriptions', () => {
  it('bills once even when two runs overlap', async () => {
    const { repo, run, due } = setup();
    const results = await Promise.all([run(), run()]);
    expect(results.map((r) => r.renewed).sort()).toEqual([0, 1]);
    expect(repo.insertReceivable).toHaveBeenCalledTimes(1);
    expect(due()).toBe('2027-01-31');
  });

  it.each([
    ['cancelled enrollment', { enrollment: { status: 'cancelled', planId: 'p1', monthlyFee: 100 } }],
    ['frozen enrollment', { enrollment: { status: 'frozen', planId: 'p1', monthlyFee: 100 } }],
    ['deleted enrollment', { enrollment: null }],
    ['free plan', { enrollment: { status: 'active', planId: 'p2', monthlyFee: 0 } }],
    ['cancelled student', { studentStatus: 'cancelled' }],
    ['deleted student', { studentStatus: null }],
  ])('does not bill a %s', async (_name, context) => {
    const { repo, run, due } = setup(context);
    expect(await run()).toEqual({ renewed: 0, skipped: 1, failed: 0 });
    expect(repo.insertReceivable).not.toHaveBeenCalled();
    expect(due()).toBe('2026-12-01');
  });

  it('bills the new price after a plan change', async () => {
    const { repo, run } = setup({ enrollment: { status: 'active', planId: 'p2', monthlyFee: 180 } });
    await run();
    expect(repo.insertReceivable.mock.calls[0][0]).toMatchObject({ plan_id: 'p2', amount: 180 });
  });

  it('gives the due date back when the charge fails, so a retry can bill it', async () => {
    const { repo, run, due } = setup();
    repo.insertReceivable.mockRejectedValueOnce(new Error('db'));
    expect(await run()).toMatchObject({ failed: 1 });
    expect(due()).toBe('2026-12-01');
    expect(await run()).toMatchObject({ renewed: 1 });
  });
});

describe('renewal dates', () => {
  it('clamps to the end of the month', () => {
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28');
    expect(addMonths('2026-12-31', 3)).toBe('2027-03-31');
  });

  it('does not bill a yearly plan every month', () => {
    const yearly = { price: 1200, duration_days: 365 };
    const contract = { recurrence: 'monthly', contractId: 'k1', amount: 1200 };
    expect(nextRenewalDate(contract, yearly, '2026-01-01')).toBe('2027-01-01');
  });
});

describe('WorkerSecretGuard', () => {
  const call = (secret: string | undefined, header?: string) =>
    new WorkerSecretGuard({ get: () => secret } as never).canActivate({
      switchToHttp: () => ({ getRequest: () => ({ headers: { 'x-worker-secret': header } }) }),
    } as never);

  it('accepts only the configured secret and stays closed without one', () => {
    expect(call('abc', 'abc')).toBe(true);
    expect(() => call('abc', 'abd')).toThrow();
    expect(() => call('abc')).toThrow();
    expect(() => call(undefined, '')).toThrow();
  });
});
