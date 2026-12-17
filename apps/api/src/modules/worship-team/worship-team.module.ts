import { Module } from '@nestjs/common';
import { PeopleModule } from '../people/people.module';
import { WorshipTeamController } from './worship-team.controller';
import { WorshipTeamService } from './worship-team.service';

@Module({
  imports: [PeopleModule],
  controllers: [WorshipTeamController],
  providers: [WorshipTeamService],
  exports: [WorshipTeamService],
})
export class WorshipTeamModule {}
