import { Module } from '@nestjs/common';
import { PeopleModule } from '../people/people.module';
import { KidsCheckinController } from './kids-checkin.controller';
import { KidsCheckinService } from './kids-checkin.service';

@Module({
  imports: [PeopleModule],
  controllers: [KidsCheckinController],
  providers: [KidsCheckinService],
  exports: [KidsCheckinService],
})
export class KidsCheckinModule {}
