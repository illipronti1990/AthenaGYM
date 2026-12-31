import { createHash, randomBytes, randomInt } from 'crypto';
import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  forwardRef,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AuthContext } from '@movvo/shared';
import { AuditService } from '../audit/audit.service';
import { MarketingMailer } from '../marketing/marketing.mailer';
import { SupabaseService } from '../supabase/supabase.service';
import { AuthUser } from './auth.types';
import { VerifyAccessCodeDto } from './dto/auth.dto';

export const STUDENT_ROLE_ID = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa8';
const ACCESS_CODE_TTL_MS = 15 * 60_000;
const ACCESS_CODE_MAX_ATTEMPTS = 5;
const ACCESS_CODE_RESEND_MS = 60_000;
/** Self-service codes per email per day: bounds how many guesses an attacker can buy. */
const ACCESS_CODE_DAILY_LIMIT = 5;
const DAY_MS = 24 * 60 * 60_000;
const AUTH_USERS_PAGE = 200;

/** Account provisioning and the email access-code flow used for first login. */
@Injectable()
export class AccountAccessService {
  constructor(
    private readonly supabase: SupabaseService,
    private readonly audit: AuditService,
    private readonly config: ConfigService,
    @Inject(forwardRef(() => MarketingMailer))
    private readonly mailer: MarketingMailer,
  ) {}

  /** The Auth admin API has no lookup by email, so walk every page. */
  async findAuthUserId(email: string): Promise<string | null> {
    const admin = this.supabase.getAdmin();
    for (let page = 1; ; page += 1) {
      const { data, error } = await admin.auth.admin.listUsers({ page, perPage: AUTH_USERS_PAGE });
      if (error) throw new BadRequestException(error.message);
      const found = data.users.find((u) => u.email?.toLowerCase() === email);
      if (found) return found.id;
      if (data.users.length < AUTH_USERS_PAGE) return null;
    }
  }

  /** Creates auth user + profile + role so the person appears in /users right away. */
  async provisionStaff(params: {
    email: string;
    fullName?: string | null;
    phone?: string | null;
    companyId: string;
    unitId: string | null;
    roleId: string;
    password?: string;
    /** Portal sign-ups may match someone who already has an account: leave that profile alone. */
    keepExistingProfile?: boolean;
  }) {
    const admin = this.supabase.getAdmin();
    const email = params.email.trim().toLowerCase();
    const devAuth = this.config.get<string>('DEV_AUTH_ENABLED') === 'true';
    const password =
      params.password || (devAuth ? 'teste123' : randomBytes(12).toString('base64url'));
    const fullName = params.fullName || email.split('@')[0];

    let userId: string;
    const { data: created, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    });

    if (error || !created.user) {
      const existingId = await this.findAuthUserId(email);
      if (!existingId) {
        throw new BadRequestException(error?.message || 'Could not create user');
      }
      userId = existingId;
      // Never reset an existing password implicitly: local dev may point at a shared database.
      if (params.password) {
        await admin.auth.admin.updateUserById(userId, { password });
      }
    } else {
      userId = created.user.id;
    }

    const { data: existingProfile } = await admin
      .from('profiles')
      .select('id, must_set_password')
      .eq('id', userId)
      .maybeSingle();
    const needsPassword =
      !existingProfile || existingProfile.must_set_password !== false;

    if (!existingProfile || !params.keepExistingProfile) {
      await admin.from('profiles').upsert(
        {
          id: userId,
          email,
          full_name: fullName,
          phone: params.phone || null,
          company_id: params.companyId,
          default_unit_id: params.unitId,
          status: 'active',
          ...(needsPassword ? { must_set_password: true } : {}),
        },
        { onConflict: 'id' },
      );
    }

    await admin.from('memberships').upsert(
      {
        profile_id: userId,
        company_id: params.companyId,
        unit_id: params.unitId,
        role: 'member',
        status: 'active',
      },
      { onConflict: 'profile_id,company_id,role' },
    );

    const existingRole = await admin
      .from('user_roles')
      .select('id')
      .eq('profile_id', userId)
      .eq('role_id', params.roleId)
      .eq('company_id', params.companyId)
      .is('deleted_at', null)
      .maybeSingle();

    if (!existingRole.data) {
      await admin.from('user_roles').insert({
        profile_id: userId,
        role_id: params.roleId,
        company_id: params.companyId,
        unit_id: params.unitId,
      });
    }

    return {
      userId,
      email,
      needsPassword,
      temporaryPassword: devAuth && created.user ? password : undefined,
    };
  }

  private hashAccessCode(code: string) {
    return createHash('sha256').update(code.trim()).digest('hex');
  }

  private appPublicUrl() {
    return (
      this.config.get<string>('APP_PUBLIC_URL') ||
      this.config.get<string>('WEB_APP_URL') ||
      'https://movvoerp.com.br'
    ).replace(/\/$/, '');
  }

  async issueAccessCode(params: {
    userId: string;
    email: string;
    companyId?: string | null;
    purpose: 'invite' | 'resend';
  }) {
    const admin = this.supabase.getAdmin();
    const email = params.email.trim().toLowerCase();
    const now = new Date().toISOString();
    await admin
      .from('access_codes')
      .update({ used_at: now })
      .eq('email', email)
      .is('used_at', null);

    const code = String(randomInt(100000, 999999));
    const { error } = await admin.from('access_codes').insert({
      email,
      user_id: params.userId,
      company_id: params.companyId || null,
      purpose: params.purpose,
      code_hash: this.hashAccessCode(code),
      expires_at: new Date(Date.now() + ACCESS_CODE_TTL_MS).toISOString(),
    });
    if (error) {
      throw new BadRequestException(error.message || 'Failed to create access code');
    }

    const appUrl = this.appPublicUrl();
    const html = this.mailer.wrap(
      'Seu código Movvo',
      `<p>Use este código para criar sua senha e acessar o Movvo ERP.</p>
       <p style="font-size:32px;letter-spacing:8px;font-weight:700;color:#D4AF37;margin:24px 0">${code}</p>
       <p>O código expira em <strong>15 minutos</strong>.</p>
       <p><a href="${appUrl}/ativar-conta?email=${encodeURIComponent(email)}" style="color:#D4AF37">Abrir tela de ativação</a></p>
       <p style="font-size:12px;color:#6b7280">Se você não esperava este e-mail, ignore.</p>`,
    );
    await this.mailer.send({
      template: 'invite',
      to: email,
      subject: 'Seu código de acesso Movvo',
      html,
    });

    const expose = this.config.get<string>('DEV_AUTH_ENABLED') === 'true';
    return { ok: true as const, ...(expose ? { debugCode: code } : {}) };
  }

  async provisionPortalAccount(params: {
    email?: string | null;
    fullName?: string | null;
    phone?: string | null;
    companyId: string;
    unitId: string | null;
    roleId?: string;
  }) {
    const email = (params.email || '').trim().toLowerCase();
    if (!email || !email.includes('@')) return { sent: false as const };
    const staff = await this.provisionStaff({
      email,
      fullName: params.fullName || null,
      phone: params.phone || null,
      companyId: params.companyId,
      unitId: params.unitId,
      roleId: params.roleId || STUDENT_ROLE_ID,
      keepExistingProfile: true,
    });
    if (!staff.needsPassword) return { sent: false as const, userId: staff.userId };
    const issued = await this.issueAccessCode({
      userId: staff.userId,
      email,
      companyId: params.companyId,
      purpose: 'invite',
    });
    return { sent: true as const, userId: staff.userId, debugCode: issued.debugCode };
  }

  async verifyAccessCode(dto: VerifyAccessCodeDto) {
    const admin = this.supabase.getAdmin();
    const email = dto.email.trim().toLowerCase();
    const code = dto.code.trim();
    if (!/^\d{6}$/.test(code)) {
      throw new BadRequestException('Informe o código de 6 dígitos');
    }
    if (!dto.password || dto.password.length < 8) {
      throw new BadRequestException('A senha deve ter no mínimo 8 caracteres');
    }

    const { data: row, error } = await admin
      .from('access_codes')
      .select('*')
      .eq('email', email)
      .is('used_at', null)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw new BadRequestException(error.message);
    if (!row) throw new BadRequestException('Código inválido ou expirado');

    const { data: profile } = await admin
      .from('profiles')
      .select('id, status')
      .eq('id', row.user_id)
      .is('deleted_at', null)
      .maybeSingle();
    if (!profile || profile.status === 'inactive') {
      throw new BadRequestException('Código inválido ou expirado');
    }

    if (new Date(String(row.expires_at)).getTime() < Date.now()) {
      await admin.from('access_codes').update({ used_at: new Date().toISOString() }).eq('id', row.id);
      throw new BadRequestException('Código expirado. Solicite um novo.');
    }

    // Spend the attempt before comparing, so parallel requests cannot exceed the limit.
    const used = Number(row.attempts || 0);
    const attempts = used + 1;
    const { data: spent, error: spendErr } = await admin
      .from('access_codes')
      .update({ attempts })
      .eq('id', row.id)
      .eq('attempts', used)
      .is('used_at', null)
      .select('id');
    if (spendErr) throw new BadRequestException(spendErr.message);
    if (!spent?.length) throw new BadRequestException('Tente novamente.');

    const correct = this.hashAccessCode(code) === String(row.code_hash);
    if (attempts > ACCESS_CODE_MAX_ATTEMPTS || (!correct && attempts === ACCESS_CODE_MAX_ATTEMPTS)) {
      await admin.from('access_codes').update({ used_at: new Date().toISOString() }).eq('id', row.id);
      throw new BadRequestException('Código bloqueado após muitas tentativas. Solicite um novo.');
    }
    if (!correct) throw new BadRequestException('Código inválido');

    const userId = String(row.user_id);
    const { error: pwdErr } = await admin.auth.admin.updateUserById(userId, {
      password: dto.password,
    });
    if (pwdErr) throw new BadRequestException(pwdErr.message || 'Não foi possível salvar a senha');

    await admin
      .from('profiles')
      .update({ must_set_password: false })
      .eq('id', userId);
    await admin
      .from('access_codes')
      .update({ used_at: new Date().toISOString() })
      .eq('id', row.id);

    await this.audit.log({
      companyId: row.company_id ? String(row.company_id) : null,
      userId,
      module: 'auth',
      action: 'access_code.verify',
      entity: 'access_codes',
      entityId: String(row.id),
    });

    return { ok: true };
  }

  /**
   * Public: first access and "forgot my password". The current password keeps working until the
   * code is used, and the answer never reveals whether the account exists.
   */
  async requestAccessCode(emailRaw: string) {
    const email = emailRaw.trim().toLowerCase();
    const admin = this.supabase.getAdmin();
    const { data: profile } = await admin
      .from('profiles')
      .select('id, company_id, status')
      .eq('email', email)
      .is('deleted_at', null)
      .maybeSingle();
    if (!profile || profile.status === 'inactive') return { ok: true };

    const { data: recent, error } = await admin
      .from('access_codes')
      .select('created_at')
      .eq('email', email)
      .gte('created_at', new Date(Date.now() - DAY_MS).toISOString());
    if (error) throw new BadRequestException('Não foi possível enviar o código');
    const latest = Math.max(0, ...(recent || []).map((r) => Date.parse(String(r.created_at))));
    if (
      (recent || []).length >= ACCESS_CODE_DAILY_LIMIT ||
      Date.now() - latest < ACCESS_CODE_RESEND_MS
    ) {
      return { ok: true };
    }

    await this.issueAccessCode({
      userId: String(profile.id),
      email,
      companyId: profile.company_id ? String(profile.company_id) : null,
      purpose: 'resend',
    });
    return { ok: true };
  }

  async issueAccessCodeForAdmin(auth: AuthContext, emailRaw: string, actor: AuthUser) {
    const email = emailRaw.trim().toLowerCase();
    const admin = this.supabase.getAdmin();
    const { data: profile } = await admin
      .from('profiles')
      .select('id, email, company_id, must_set_password')
      .eq('email', email)
      .is('deleted_at', null)
      .maybeSingle();
    if (!profile) throw new NotFoundException('Usuário não encontrado com este e-mail');
    if (
      !auth.isSuperAdmin &&
      (!profile.company_id || !auth.companyIds.includes(String(profile.company_id)))
    ) {
      throw new ForbiddenException('Company not allowed');
    }
    // Issuing a code locks the account until it is used, so student-only callers cannot target staff.
    if (!auth.isSuperAdmin && !auth.permissions.includes('users.create')) {
      const { data: roles } = await admin
        .from('user_roles')
        .select('role_id')
        .eq('profile_id', profile.id)
        .is('deleted_at', null);
      if (!roles?.length || roles.some((r) => String(r.role_id) !== STUDENT_ROLE_ID)) {
        throw new ForbiddenException('Sem permissão para redefinir o acesso deste usuário');
      }
    }
    await admin.from('profiles').update({ must_set_password: true }).eq('id', profile.id);
    const issued = await this.issueAccessCode({
      userId: String(profile.id),
      email,
      companyId: profile.company_id ? String(profile.company_id) : auth.companyId,
      purpose: 'resend',
    });
    await this.audit.log({
      companyId: auth.companyId,
      userId: actor.id,
      module: 'auth',
      action: 'access_code.issue',
      entity: 'profiles',
      entityId: String(profile.id),
    });
    return { ok: true, email, debugCode: issued.debugCode };
  }
}
