-- Enable Row Level Security on Prisma's internal migrations table (blocks direct PostgREST/Data API access)
ALTER TABLE "public"."_prisma_migrations" ENABLE ROW LEVEL SECURITY;

-- Add covering indexes for foreign keys flagged by Supabase performance advisor
CREATE INDEX "worship_member_skills_function_id_idx" ON "worship_member_skills"("function_id");
CREATE INDEX "worship_schedule_constraints_team_member_id_idx" ON "worship_schedule_constraints"("team_member_id");
CREATE INDEX "worship_service_repertoire_items_song_id_idx" ON "worship_service_repertoire_items"("song_id");
CREATE INDEX "worship_song_minister_keys_minister_team_member_id_idx" ON "worship_song_minister_keys"("minister_team_member_id");
CREATE INDEX "worship_song_tag_assignments_tag_id_idx" ON "worship_song_tag_assignments"("tag_id");
