import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { PrismaModule } from './common/database/prisma.module';
import { GlobalExceptionFilter } from './common/errors/global-exception.filter';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { validateEnv } from './config/env.schema';
import { HolyricsBridgeModule } from './modules/holyrics-bridge/holyrics-bridge.module';
import { IdentityModule } from './modules/identity/identity.module';
import { KidsCheckinModule } from './modules/kids-checkin/kids-checkin.module';
import { KidsSchedulingModule } from './modules/kids-scheduling/kids-scheduling.module';
import { MembersOverviewModule } from './modules/members-overview/members-overview.module';
import { PeopleModule } from './modules/people/people.module';
import { WorshipChordEditorModule } from './modules/worship-chord-editor/worship-chord-editor.module';
import { WorshipRepertoireModule } from './modules/worship-repertoire/worship-repertoire.module';
import { WorshipSchedulingModule } from './modules/worship-scheduling/worship-scheduling.module';
import { WorshipTeamModule } from './modules/worship-team/worship-team.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnv,
    }),
    PrismaModule,
    IdentityModule,
    PeopleModule,
    KidsCheckinModule,
    KidsSchedulingModule,
    HolyricsBridgeModule,
    WorshipTeamModule,
    WorshipSchedulingModule,
    WorshipRepertoireModule,
    WorshipChordEditorModule,
    MembersOverviewModule,
  ],
  providers: [
    {
      provide: APP_FILTER,
      useClass: GlobalExceptionFilter,
    },
    {
      provide: APP_GUARD,
      useExisting: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useExisting: RolesGuard,
    },
  ],
})
export class AppModule {}
