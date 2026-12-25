import { Module } from '@nestjs/common';
import { KidsCheckinModule } from '../kids-checkin/kids-checkin.module';
import { PeopleModule } from '../people/people.module';
import { WorshipTeamModule } from '../worship-team/worship-team.module';
import { MembersOverviewController } from './members-overview.controller';
import { MembersOverviewService } from './members-overview.service';

@Module({
  imports: [PeopleModule, WorshipTeamModule, KidsCheckinModule],
  controllers: [MembersOverviewController],
  providers: [MembersOverviewService],
  exports: [MembersOverviewService],
})
export class MembersOverviewModule {}
