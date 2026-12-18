-- CreateTable
CREATE TABLE "worship_song_tags" (
    "id" UUID NOT NULL,
    "church_id" UUID NOT NULL,
    "name" VARCHAR(60) NOT NULL,
    "slug" VARCHAR(60) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "worship_song_tags_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "worship_songs" (
    "id" UUID NOT NULL,
    "church_id" UUID NOT NULL,
    "title" VARCHAR(140) NOT NULL,
    "artist" VARCHAR(120),
    "opening_line" VARCHAR(240),
    "default_key" VARCHAR(6),
    "frequent_keys" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "chord_chart_url" TEXT,
    "reference_url" TEXT,
    "lyrics" TEXT,
    "notes" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "worship_songs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "worship_song_tag_assignments" (
    "id" UUID NOT NULL,
    "church_id" UUID NOT NULL,
    "song_id" UUID NOT NULL,
    "tag_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "worship_song_tag_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "worship_song_minister_keys" (
    "id" UUID NOT NULL,
    "church_id" UUID NOT NULL,
    "song_id" UUID NOT NULL,
    "minister_team_member_id" UUID NOT NULL,
    "preferred_key" VARCHAR(6) NOT NULL,
    "last_used_service_date" DATE NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "worship_song_minister_keys_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "worship_service_repertoire_items" (
    "id" UUID NOT NULL,
    "church_id" UUID NOT NULL,
    "service_id" UUID NOT NULL,
    "song_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "musical_key" VARCHAR(6),
    "minister_team_member_id" UUID,
    "notes" VARCHAR(300),
    "created_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "worship_service_repertoire_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "worship_song_tags_church_id_name_idx" ON "worship_song_tags"("church_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "worship_song_tags_church_id_slug_key" ON "worship_song_tags"("church_id", "slug");

-- CreateIndex
CREATE INDEX "worship_songs_church_id_is_active_title_idx" ON "worship_songs"("church_id", "is_active", "title");

-- CreateIndex
CREATE INDEX "worship_songs_created_by_user_id_idx" ON "worship_songs"("created_by_user_id");

-- CreateIndex
CREATE INDEX "worship_song_tag_assignments_church_id_tag_id_idx" ON "worship_song_tag_assignments"("church_id", "tag_id");

-- CreateIndex
CREATE INDEX "worship_song_tag_assignments_song_id_idx" ON "worship_song_tag_assignments"("song_id");

-- CreateIndex
CREATE UNIQUE INDEX "worship_song_tag_assignments_song_id_tag_id_key" ON "worship_song_tag_assignments"("song_id", "tag_id");

-- CreateIndex
CREATE INDEX "worship_song_minister_keys_church_id_minister_team_member_i_idx" ON "worship_song_minister_keys"("church_id", "minister_team_member_id");

-- CreateIndex
CREATE INDEX "worship_song_minister_keys_song_id_idx" ON "worship_song_minister_keys"("song_id");

-- CreateIndex
CREATE UNIQUE INDEX "worship_song_minister_keys_song_id_minister_team_member_id_key" ON "worship_song_minister_keys"("song_id", "minister_team_member_id");

-- CreateIndex
CREATE INDEX "worship_service_repertoire_items_church_id_service_id_posit_idx" ON "worship_service_repertoire_items"("church_id", "service_id", "position");

-- CreateIndex
CREATE INDEX "worship_service_repertoire_items_church_id_song_id_idx" ON "worship_service_repertoire_items"("church_id", "song_id");

-- CreateIndex
CREATE INDEX "worship_service_repertoire_items_minister_team_member_id_idx" ON "worship_service_repertoire_items"("minister_team_member_id");

-- CreateIndex
CREATE INDEX "worship_service_repertoire_items_created_by_user_id_idx" ON "worship_service_repertoire_items"("created_by_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "worship_service_repertoire_items_service_id_song_id_key" ON "worship_service_repertoire_items"("service_id", "song_id");

-- AddForeignKey
ALTER TABLE "worship_song_tags" ADD CONSTRAINT "worship_song_tags_church_id_fkey" FOREIGN KEY ("church_id") REFERENCES "churches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worship_songs" ADD CONSTRAINT "worship_songs_church_id_fkey" FOREIGN KEY ("church_id") REFERENCES "churches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worship_songs" ADD CONSTRAINT "worship_songs_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worship_song_tag_assignments" ADD CONSTRAINT "worship_song_tag_assignments_church_id_fkey" FOREIGN KEY ("church_id") REFERENCES "churches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worship_song_tag_assignments" ADD CONSTRAINT "worship_song_tag_assignments_song_id_fkey" FOREIGN KEY ("song_id") REFERENCES "worship_songs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worship_song_tag_assignments" ADD CONSTRAINT "worship_song_tag_assignments_tag_id_fkey" FOREIGN KEY ("tag_id") REFERENCES "worship_song_tags"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worship_song_minister_keys" ADD CONSTRAINT "worship_song_minister_keys_church_id_fkey" FOREIGN KEY ("church_id") REFERENCES "churches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worship_song_minister_keys" ADD CONSTRAINT "worship_song_minister_keys_song_id_fkey" FOREIGN KEY ("song_id") REFERENCES "worship_songs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worship_song_minister_keys" ADD CONSTRAINT "worship_song_minister_keys_minister_team_member_id_fkey" FOREIGN KEY ("minister_team_member_id") REFERENCES "worship_team_members"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worship_service_repertoire_items" ADD CONSTRAINT "worship_service_repertoire_items_church_id_fkey" FOREIGN KEY ("church_id") REFERENCES "churches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worship_service_repertoire_items" ADD CONSTRAINT "worship_service_repertoire_items_service_id_fkey" FOREIGN KEY ("service_id") REFERENCES "worship_schedule_services"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worship_service_repertoire_items" ADD CONSTRAINT "worship_service_repertoire_items_song_id_fkey" FOREIGN KEY ("song_id") REFERENCES "worship_songs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worship_service_repertoire_items" ADD CONSTRAINT "worship_service_repertoire_items_minister_team_member_id_fkey" FOREIGN KEY ("minister_team_member_id") REFERENCES "worship_team_members"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worship_service_repertoire_items" ADD CONSTRAINT "worship_service_repertoire_items_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Structural integrity CHECK constraints
ALTER TABLE "public"."worship_songs"
  ADD CONSTRAINT "worship_songs_default_key_check"
  CHECK ("default_key" IS NULL OR "default_key" ~ '^[A-G](#|b)?m?$');

ALTER TABLE "public"."worship_songs"
  ADD CONSTRAINT "worship_songs_chord_chart_url_check"
  CHECK ("chord_chart_url" IS NULL OR "chord_chart_url" ~* '^https?://');

ALTER TABLE "public"."worship_songs"
  ADD CONSTRAINT "worship_songs_reference_url_check"
  CHECK ("reference_url" IS NULL OR "reference_url" ~* '^https?://');

ALTER TABLE "public"."worship_song_minister_keys"
  ADD CONSTRAINT "worship_song_minister_keys_preferred_key_check"
  CHECK ("preferred_key" ~ '^[A-G](#|b)?m?$');

ALTER TABLE "public"."worship_service_repertoire_items"
  ADD CONSTRAINT "worship_service_repertoire_items_position_check"
  CHECK ("position" >= 1);

ALTER TABLE "public"."worship_service_repertoire_items"
  ADD CONSTRAINT "worship_service_repertoire_items_musical_key_check"
  CHECK ("musical_key" IS NULL OR "musical_key" ~ '^[A-G](#|b)?m?$');

-- Enable Row Level Security on all public tables (blocks direct PostgREST/Data API access)
ALTER TABLE "public"."worship_song_tags" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."worship_songs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."worship_song_tag_assignments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."worship_song_minister_keys" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."worship_service_repertoire_items" ENABLE ROW LEVEL SECURITY;
