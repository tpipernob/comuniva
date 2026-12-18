import { Module } from '@nestjs/common';
import { WorshipSchedulingModule } from '../worship-scheduling/worship-scheduling.module';
import { WorshipTeamModule } from '../worship-team/worship-team.module';
import { WorshipRepertoireController } from './worship-repertoire.controller';
import { WorshipRepertoireService } from './worship-repertoire.service';

@Module({
  imports: [WorshipTeamModule, WorshipSchedulingModule],
  controllers: [WorshipRepertoireController],
  providers: [WorshipRepertoireService],
})
export class WorshipRepertoireModule {}
