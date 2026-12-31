import { Module, forwardRef } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { SupabaseModule } from '../supabase/supabase.module';
import { MarketingController } from './marketing.controller';
import { MarketingMailer } from './marketing.mailer';
import { MarketingService } from './marketing.service';

@Module({
  imports: [SupabaseModule, forwardRef(() => AuthModule)],
  controllers: [MarketingController],
  providers: [MarketingService, MarketingMailer],
  exports: [MarketingService, MarketingMailer],
})
export class MarketingModule {}
