import { Module } from '@nestjs/common';
import { KidsCheckinModule } from '../kids-checkin/kids-checkin.module';
import { BridgeTokenGuard } from './bridge-token.guard';
import { HolyricsBridgeController } from './holyrics-bridge.controller';
import { HolyricsBridgeService } from './holyrics-bridge.service';

@Module({
  imports: [KidsCheckinModule],
  controllers: [HolyricsBridgeController],
  providers: [HolyricsBridgeService, BridgeTokenGuard],
  exports: [HolyricsBridgeService],
})
export class HolyricsBridgeModule {}
