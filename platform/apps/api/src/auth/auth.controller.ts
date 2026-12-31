import {
  Body,
  Controller,
  Get,
  Headers,
  Patch,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { AuthContext } from '@movvo/shared';
import { CurrentAuth, CurrentUser } from '../common/decorators/current.decorators';
import { Permissions } from '../common/decorators/rbac.decorators';
import {
  CompanyGuard,
  PermissionsGuard,
  UnitGuard,
} from '../common/guards/rbac.guards';
import { AuthUser } from './auth.types';
import { AccountAccessService } from './account-access.service';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './jwt-auth.guard';
import {
  AcceptInviteDto,
  ChangePasswordDto,
  DevLoginDto,
  InviteUserDto,
  LoginEventDto,
  ResendAccessCodeDto,
  ResetPasswordDto,
  UpdateProfileDto,
  VerifyAccessCodeDto,
} from './dto/auth.dto';
import {
  InMemoryRateLimitGuard,
  ThrottleLimit,
} from '../security/rate-limit.guard';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly accounts: AccountAccessService,
  ) {}

  @Post('dev-login')
  @ApiOperation({ summary: 'DEV only — login against Supabase profiles (no Auth API)' })
  @ApiResponse({ status: 200, description: 'accessToken + user' })
  @ApiResponse({ status: 401, description: 'Disabled or invalid credentials' })
  devLogin(@Body() dto: DevLoginDto) {
    return this.auth.devLogin(dto);
  }

  @Post('login-events')
  @ApiOperation({ summary: 'Registrar tentativa de login (IP, navegador, horário)' })
  @UseGuards(InMemoryRateLimitGuard)
  @ThrottleLimit(5, 60)
  loginEvent(
    @Body() dto: LoginEventDto,
    @Headers('x-forwarded-for') forwarded?: string,
    @Headers('x-client-browser') clientBrowser?: string,
    @Headers('user-agent') userAgent?: string,
    @Req() req?: { ip?: string },
  ) {
    const ip =
      (forwarded || '').split(',')[0]?.trim() ||
      req?.ip ||
      undefined;
    const browser = clientBrowser || userAgent;
    return this.auth.recordLoginEvent(dto, ip, browser);
  }

  @Post('logout')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Registrar logout na auditoria' })
  logout(
    @CurrentUser() user: AuthUser,
    @Headers('x-forwarded-for') forwarded?: string,
    @Headers('user-agent') browser?: string,
    @Req() req?: { ip?: string },
  ) {
    const ip = (forwarded || '').split(',')[0]?.trim() || req?.ip;
    return this.auth.recordLogout(user, ip, browser);
  }

  @Post('session')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, CompanyGuard)
  @ApiOperation({ summary: 'Registrar sessão ativa após login' })
  registerSession(
    @CurrentUser() user: AuthUser,
    @CurrentAuth() auth: AuthContext,
    @Req() req: { headers: { authorization?: string }; ip?: string },
    @Headers('x-forwarded-for') forwarded?: string,
    @Headers('user-agent') browser?: string,
  ) {
    const token = (req.headers.authorization || '').slice(7).trim();
    const ip = (forwarded || '').split(',')[0]?.trim() || req.ip;
    return this.auth.registerSessionAfterLogin({
      userId: user.id,
      companyId: auth.companyId || null,
      accessToken: token,
      ip,
      browser,
    });
  }

  @Get('me')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, CompanyGuard, UnitGuard)
  @ApiOperation({ summary: 'Current profile + RBAC context' })
  @ApiResponse({ status: 200, description: 'MeResponse' })
  me(@CurrentUser() user: AuthUser) {
    return this.auth.me(user);
  }

  @Post('invite')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, PermissionsGuard, CompanyGuard)
  @Permissions('users.create')
  @ApiOperation({ summary: 'Invite user by email' })
  invite(
    @CurrentUser() user: AuthUser,
    @CurrentAuth() auth: AuthContext,
    @Body() dto: InviteUserDto,
    @Headers('x-forwarded-for') ip?: string,
    @Headers('user-agent') browser?: string,
  ) {
    return this.auth.invite(user, auth, dto, ip, browser);
  }

  @Post('accept')
  @ApiOperation({ summary: 'Accept invite and set password' })
  accept(@Body() dto: AcceptInviteDto) {
    return this.auth.accept(dto);
  }

  @Post('access-code/verify')
  @UseGuards(InMemoryRateLimitGuard)
  @ThrottleLimit(8, 60)
  @ApiOperation({ summary: 'Verify email access code and set password' })
  verifyAccessCode(@Body() dto: VerifyAccessCodeDto) {
    return this.accounts.verifyAccessCode(dto);
  }

  @Post('access-code/resend')
  @UseGuards(InMemoryRateLimitGuard)
  @ThrottleLimit(3, 60)
  @ApiOperation({ summary: 'Resend access code to email (public)' })
  resendAccessCode(@Body() dto: ResendAccessCodeDto) {
    return this.accounts.requestAccessCode(dto.email);
  }

  @Post('access-code/issue')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, PermissionsGuard, CompanyGuard)
  @Permissions('users.create', 'students.create')
  @ApiOperation({ summary: 'Admin: issue a new 15-minute access code' })
  issueAccessCode(
    @CurrentUser() user: AuthUser,
    @CurrentAuth() auth: AuthContext,
    @Body() dto: ResendAccessCodeDto,
  ) {
    return this.accounts.issueAccessCodeForAdmin(auth, dto.email, user);
  }

  @Post('change-password')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Change password for current user' })
  changePassword(
    @Req() req: { headers: { authorization?: string } },
    @Body() dto: ChangePasswordDto,
  ) {
    const token = (req.headers.authorization || '').slice(7).trim();
    return this.auth.changePassword(token, dto);
  }

  @Post('reset-password')
  @UseGuards(InMemoryRateLimitGuard)
  @ThrottleLimit(3, 60)
  @ApiOperation({ summary: 'Email a 6-digit code to create a new password' })
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.accounts.requestAccessCode(dto.email);
  }

  @Patch('profile')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Update own profile' })
  updateProfile(@CurrentUser() user: AuthUser, @Body() dto: UpdateProfileDto) {
    return this.auth.updateProfile(user, dto);
  }

  @Post('profile/avatar')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @UseInterceptors(FileInterceptor('file'))
  @ApiOperation({ summary: 'Upload profile avatar' })
  uploadAvatar(
    @CurrentUser() user: AuthUser,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.auth.uploadAvatar(user, file);
  }
}
