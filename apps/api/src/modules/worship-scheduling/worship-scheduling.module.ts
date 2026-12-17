import { Module } from '@nestjs/common';
import { WorshipTeamModule } from '../worship-team/worship-team.module';
import { WorshipSchedulingController } from './worship-scheduling.controller';
import { WorshipSchedulingService } from './worship-scheduling.service';

@Module({
  imports: [WorshipTeamModule],
  controllers: [WorshipSchedulingController],
  providers: [WorshipSchedulingService],
  exports: [WorshipSchedulingService],
})
export class WorshipSchedulingModule {}
