-- CreateTable
CREATE TABLE "worship_song_charts" (
    "id" UUID NOT NULL,
    "church_id" UUID NOT NULL,
    "song_id" UUID NOT NULL,
    "content_chord_pro" TEXT NOT NULL,
    "original_key" VARCHAR(6),
    "bpm" INTEGER,
    "time_signature" VARCHAR(10),
    "capo" INTEGER NOT NULL DEFAULT 0,
    "source_url" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "updated_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "worship_song_charts_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "worship_song_charts_original_key_check" CHECK ("original_key" IS NULL OR "original_key" ~ '^[A-G](#|b)?m?$'),
    CONSTRAINT "worship_song_charts_bpm_check" CHECK ("bpm" IS NULL OR ("bpm" >= 30 AND "bpm" <= 300)),
    CONSTRAINT "worship_song_charts_capo_check" CHECK ("capo" >= 0 AND "capo" <= 12),
    CONSTRAINT "worship_song_charts_time_signature_check" CHECK ("time_signature" IS NULL OR "time_signature" ~ '^[0-9]{1,2}/[0-9]{1,2}$'),
    CONSTRAINT "worship_song_charts_source_url_check" CHECK ("source_url" IS NULL OR "source_url" ~* '^https?://'),
    CONSTRAINT "worship_song_charts_version_check" CHECK ("version" >= 1)
);

-- CreateTable
CREATE TABLE "worship_song_chart_revisions" (
    "id" UUID NOT NULL,
    "church_id" UUID NOT NULL,
    "chart_id" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "content_chord_pro" TEXT NOT NULL,
    "original_key" VARCHAR(6),
    "bpm" INTEGER,
    "time_signature" VARCHAR(10),
    "capo" INTEGER NOT NULL DEFAULT 0,
    "source_url" TEXT,
    "edited_by_user_id" UUID,
    "change_summary" VARCHAR(160),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "worship_song_chart_revisions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "worship_song_chart_revisions_original_key_check" CHECK ("original_key" IS NULL OR "original_key" ~ '^[A-G](#|b)?m?$'),
    CONSTRAINT "worship_song_chart_revisions_bpm_check" CHECK ("bpm" IS NULL OR ("bpm" >= 30 AND "bpm" <= 300)),
    CONSTRAINT "worship_song_chart_revisions_capo_check" CHECK ("capo" >= 0 AND "capo" <= 12),
    CONSTRAINT "worship_song_chart_revisions_time_signature_check" CHECK ("time_signature" IS NULL OR "time_signature" ~ '^[0-9]{1,2}/[0-9]{1,2}$'),
    CONSTRAINT "worship_song_chart_revisions_source_url_check" CHECK ("source_url" IS NULL OR "source_url" ~* '^https?://'),
    CONSTRAINT "worship_song_chart_revisions_version_check" CHECK ("version" >= 1)
);

-- CreateIndex
CREATE UNIQUE INDEX "worship_song_charts_song_id_key" ON "worship_song_charts"("song_id");

-- CreateIndex
CREATE INDEX "worship_song_charts_church_id_idx" ON "worship_song_charts"("church_id");

-- CreateIndex
CREATE INDEX "worship_song_charts_updated_by_user_id_idx" ON "worship_song_charts"("updated_by_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "worship_song_chart_revisions_chart_id_version_key" ON "worship_song_chart_revisions"("chart_id", "version");

-- CreateIndex
CREATE INDEX "worship_song_chart_revisions_church_id_chart_id_idx" ON "worship_song_chart_revisions"("church_id", "chart_id");

-- CreateIndex
CREATE INDEX "worship_song_chart_revisions_chart_id_version_idx" ON "worship_song_chart_revisions"("chart_id", "version" DESC);

-- CreateIndex
CREATE INDEX "worship_song_chart_revisions_edited_by_user_id_idx" ON "worship_song_chart_revisions"("edited_by_user_id");

-- AddForeignKey
ALTER TABLE "worship_song_charts" ADD CONSTRAINT "worship_song_charts_church_id_fkey" FOREIGN KEY ("church_id") REFERENCES "churches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worship_song_charts" ADD CONSTRAINT "worship_song_charts_song_id_fkey" FOREIGN KEY ("song_id") REFERENCES "worship_songs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worship_song_charts" ADD CONSTRAINT "worship_song_charts_updated_by_user_id_fkey" FOREIGN KEY ("updated_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worship_song_chart_revisions" ADD CONSTRAINT "worship_song_chart_revisions_church_id_fkey" FOREIGN KEY ("church_id") REFERENCES "churches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worship_song_chart_revisions" ADD CONSTRAINT "worship_song_chart_revisions_chart_id_fkey" FOREIGN KEY ("chart_id") REFERENCES "worship_song_charts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worship_song_chart_revisions" ADD CONSTRAINT "worship_song_chart_revisions_edited_by_user_id_fkey" FOREIGN KEY ("edited_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Enable Row Level Security (blocks direct PostgREST/Data API access)
ALTER TABLE "public"."worship_song_charts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."worship_song_chart_revisions" ENABLE ROW LEVEL SECURITY;
