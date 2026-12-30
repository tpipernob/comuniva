import { Module } from '@nestjs/common';
import { PeopleController } from './people.controller';
import { PeopleFamilySelfService } from './people-family-self.service';
import { PeopleMergeService } from './people-merge.service';
import { PeopleService } from './people.service';

@Module({
  controllers: [PeopleController],
  providers: [PeopleService, PeopleFamilySelfService, PeopleMergeService],
  exports: [PeopleService],
})
export class PeopleModule {}
