import { Module, forwardRef } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { MarketingModule } from '../marketing/marketing.module';
import { SupabaseModule } from '../supabase/supabase.module';
import {
  CompanyGuard,
  PermissionsGuard,
  RolesGuard,
  UnitGuard,
} from '../common/guards/rbac.guards';
import { InMemoryRateLimitGuard } from '../security/rate-limit.guard';
import { AccountAccessService } from './account-access.service';
import { AuthContextService } from './auth-context.service';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './jwt-auth.guard';

@Module({
  imports: [AuditModule, SupabaseModule, forwardRef(() => MarketingModule)],
  controllers: [AuthController],
  providers: [
    JwtAuthGuard,
    AuthContextService,
    AuthService,
    AccountAccessService,
    RolesGuard,
    PermissionsGuard,
    CompanyGuard,
    UnitGuard,
    InMemoryRateLimitGuard,
  ],
  exports: [
    JwtAuthGuard,
    AuthContextService,
    AuthService,
    AccountAccessService,
    RolesGuard,
    PermissionsGuard,
    CompanyGuard,
    UnitGuard,
  ],
})
export class AuthModule {}
