import { calcReceivableNet, calcReceivableRemaining, buildDre, type AuthContext, type DelinquencyReport, type DueAlertItem } from '@movvo/shared';
import { AuthUser } from '../auth/auth.types';
import { ReconciliationImportDto } from './dto/finance.dto';
import { companyIds, primaryCompany, type FinanceRuntime } from './finance.runtime';

export async function delinquency(rt: FinanceRuntime, auth: AuthContext): Promise<DelinquencyReport> {
  const ids = companyIds(auth);
  const today = new Date().toISOString().slice(0, 10);
  await rt.repo.markOverdueReceivables(ids, today);
  const rows = await rt.repo.delinquencyRows(ids, today);
  const dash = await rt.repo.dashboardStats(ids);
  const byStudent = new Map<
    string,
    { amount: number; days: number; receivableIds: string[] }
  >();
  for (const r of rows) {
    if (!r.studentId) continue;
    const remaining = calcReceivableRemaining(r);
    if (remaining <= 0) continue;
    const days = Math.max(
      1,
      Math.floor((new Date(today).getTime() - new Date(r.dueDate).getTime()) / 86400000),
    );
    const cur = byStudent.get(r.studentId) || { amount: 0, days: 0, receivableIds: [] };
    cur.amount += remaining;
    cur.days = Math.max(cur.days, days);
    cur.receivableIds.push(r.id);
    byStudent.set(r.studentId, cur);
  }
  const students = await rt.repo.getStudentsByIds([...byStudent.keys()]);
  const studentMap = new Map(students.map((s) => [s.id, s]));
  const items = [...byStudent.entries()]
    .map(([studentId, v]) => {
      const s = studentMap.get(studentId);
      return {
        studentId,
        studentName: s?.full_name || 'Aluno',
        phone: s?.phone || null,
        email: s?.email || null,
        daysOverdue: v.days,
        amount: Math.round(v.amount * 100) / 100,
        receivableIds: v.receivableIds,
      };
    })
    .sort((a, b) => b.amount - a.amount);
  const totalAmount = items.reduce((a, i) => a + i.amount, 0);
  return {
    count: items.length,
    totalAmount: Math.round(totalAmount * 100) / 100,
    revenueAtRiskPercent:
      dash.monthRevenue > 0
        ? Math.round((totalAmount / dash.monthRevenue) * 1000) / 10
        : 0,
    items,
  };
}

export async function dueAlerts(rt: FinanceRuntime, auth: AuthContext, daysCsv?: string): Promise<DueAlertItem[]> {
  const days = (daysCsv || '30,15,7,3,1')
    .split(',')
    .map((d) => Number(d.trim()))
    .filter((n) => Number.isFinite(n) && n >= 0);
  const rows = await rt.repo.dueAlertReceivables(
    companyIds(auth),
    days.length ? days : [30, 15, 7, 3, 1],
  );
  const studentIds = [...new Set(rows.map((r) => r.studentId).filter(Boolean))] as string[];
  const students = await rt.repo.getStudentsByIds(studentIds);
  const map = new Map(students.map((s) => [s.id, s.full_name]));
  const today = new Date().toISOString().slice(0, 10);
  return rows.map((r) => ({
    id: r.id,
    studentId: r.studentId,
    studentName: r.studentId ? map.get(r.studentId) || null : null,
    description: r.description,
    amount: calcReceivableRemaining(r),
    dueDate: r.dueDate,
    daysUntilDue: Math.floor(
      (new Date(r.dueDate).getTime() - new Date(today).getTime()) / 86400000,
    ),
  }));
}

export async function dre(rt: FinanceRuntime, auth: AuthContext, from?: string, to?: string) {
  const ids = companyIds(auth);
  const start =
    from || new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10);
  const end = to || new Date().toISOString().slice(0, 10);
  const receivables = await rt.repo.sumReceivables(ids, undefined, start, end);
  const payables = await rt.repo.sumPayables(ids, start, end);
  let gross = 0;
  let discounts = 0;
  for (const r of receivables) {
    if (r.status === 'cancelled') continue;
    gross += Number(r.amount);
    discounts += Number(r.discount || 0);
  }
  const costs = 0;
  let expenses = 0;
  for (const p of payables) {
    if (p.status === 'cancelled') continue;
    expenses += Number(p.amount);
  }
  return buildDre({
    from: start,
    to: end,
    grossRevenue: Math.round(gross * 100) / 100,
    discounts: Math.round(discounts * 100) / 100,
    costs: Math.round(costs * 100) / 100,
    expenses: Math.round(expenses * 100) / 100,
  });
}

export function parseStatement(
  format: string,
  content: string,
): Array<{ date: string; description: string; amount: number; fitid?: string }> {
  if (format === 'csv') {
    return content
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.toLowerCase().startsWith('date'))
      .map((line) => {
        const [date, description, amount] = line.split(/[,;]/);
        return {
          date: (date || '').trim().slice(0, 10),
          description: (description || '').trim(),
          amount: Number(String(amount || '0').replace(',', '.')),
        };
      })
      .filter((r) => r.date && !Number.isNaN(r.amount));
  }
  const rows: Array<{ date: string; description: string; amount: number; fitid?: string }> = [];
  const blocks = content.split(/<STMTTRN>/i).slice(1);
  for (const b of blocks) {
    const dt = b.match(/<DTPOSTED>(\d{8})/i)?.[1];
    const amt = b.match(/<TRNAMT>([-\d.]+)/i)?.[1];
    const memo = b.match(/<MEMO>([^<\r\n]+)/i)?.[1] || '';
    const fitid = b.match(/<FITID>([^<\r\n]+)/i)?.[1];
    if (!dt || !amt) continue;
    rows.push({
      date: `${dt.slice(0, 4)}-${dt.slice(4, 6)}-${dt.slice(6, 8)}`,
      description: memo.trim(),
      amount: Number(amt),
      fitid,
    });
  }
  return rows;
}

export async function autoMatch(rt: FinanceRuntime, companyId: string) {
  const lines = await rt.repo.listUnmatchedLines([companyId]);
  const receivables = await rt.repo.listReceivables([companyId]);
  const open = receivables.filter((r) => r.status === 'open' || r.status === 'overdue');
  let matched = 0;
  for (const line of lines) {
    if (String(line.direction) !== 'in') continue;
    const amount = Number(line.amount);
    const date = String(line.posted_at);
    const hit = open.find(
      (r) =>
        Math.abs(calcReceivableNet(r) - amount) < 0.01 &&
        Math.abs(new Date(r.dueDate).getTime() - new Date(date).getTime()) <= 5 * 86400000,
    );
    if (!hit) continue;
    await rt.repo.updateBankLine(String(line.id), {
      matched_receivable_id: hit.id,
      status: 'matched',
    });
    await rt.repo.updateReceivable(hit.id, {
      status: 'paid',
      paid_at: new Date().toISOString(),
    });
    await rt.repo.insertCashMovement({
      company_id: companyId,
      movement_date: date,
      direction: 'in',
      amount,
      description: `Conciliação ${hit.description}`,
      source_type: 'bank_statement_line',
      source_id: line.id,
    });
    matched += 1;
    open.splice(open.indexOf(hit), 1);
  }
  return matched;
}

export async function importReconciliation(
  rt: FinanceRuntime,
  user: AuthUser,
  auth: AuthContext,
  dto: ReconciliationImportDto,
) {
  const companyId = primaryCompany(auth, dto.companyId || auth.companyId);
  const statement = await rt.repo.insertBankStatement({
    company_id: companyId,
    financial_account_id: dto.financialAccountId || null,
    source_format: dto.format,
    file_name: dto.fileName || null,
    created_by: user.id,
  });
  const lines = parseStatement(dto.format, dto.content);
  await rt.repo.insertBankLines(
    lines.map((l) => ({
      statement_id: statement.id,
      company_id: companyId,
      posted_at: l.date,
      description: l.description,
      amount: Math.abs(l.amount),
      direction: l.amount >= 0 ? 'in' : 'out',
      fitid: l.fitid || null,
      status: 'unmatched',
    })),
  );
  const matched = await autoMatch(rt, companyId);
  return { statementId: statement.id, imported: lines.length, matched };
}
