import { Module } from '@nestjs/common';
import { KidsCheckinModule } from '../kids-checkin/kids-checkin.module';
import { KidsSchedulingController } from './kids-scheduling.controller';
import { KidsSchedulingService } from './kids-scheduling.service';

@Module({
  imports: [KidsCheckinModule],
  controllers: [KidsSchedulingController],
  providers: [KidsSchedulingService],
  exports: [KidsSchedulingService],
})
export class KidsSchedulingModule {}
