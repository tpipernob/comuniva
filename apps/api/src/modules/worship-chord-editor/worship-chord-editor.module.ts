import { Module } from '@nestjs/common';
import { WorshipSchedulingModule } from '../worship-scheduling/worship-scheduling.module';
import { WorshipTeamModule } from '../worship-team/worship-team.module';
import { UrlImporterService } from './url-importer.service';
import { WorshipChordEditorController } from './worship-chord-editor.controller';
import { WorshipChordEditorService } from './worship-chord-editor.service';

@Module({
  imports: [WorshipTeamModule, WorshipSchedulingModule],
  controllers: [WorshipChordEditorController],
  providers: [WorshipChordEditorService, UrlImporterService],
  exports: [WorshipChordEditorService],
})
export class WorshipChordEditorModule {}
