-- CreateEnum
CREATE TYPE "worship_tablature_instrument" AS ENUM ('GUITAR_6', 'ACOUSTIC_GUITAR_6', 'BASS_4', 'BASS_5', 'UKULELE_4');

-- CreateEnum
CREATE TYPE "worship_tablature_tuning" AS ENUM ('STANDARD', 'DROP_D', 'HALF_STEP_DOWN', 'FULL_STEP_DOWN');

-- CreateEnum
CREATE TYPE "worship_tablature_part" AS ENUM ('INTRO', 'RIFF', 'VERSE', 'PRE_CHORUS', 'CHORUS', 'BRIDGE', 'SOLO', 'INTERLUDE', 'OUTRO', 'CUSTOM');

-- CreateTable
CREATE TABLE "worship_song_tablatures" (
    "id" UUID NOT NULL,
    "church_id" UUID NOT NULL,
    "song_id" UUID NOT NULL,
    "instrument" "worship_tablature_instrument" NOT NULL,
    "tuning" "worship_tablature_tuning" NOT NULL DEFAULT 'STANDARD',
    "part" "worship_tablature_part" NOT NULL,
    "part_label" VARCHAR(60),
    "base_key" VARCHAR(6),
    "notes" VARCHAR(300),
    "display_order" INTEGER NOT NULL DEFAULT 0,
    "content" JSONB NOT NULL,
    "created_by_user_id" UUID,
    "updated_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "worship_song_tablatures_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "worship_song_tablatures_base_key_check" CHECK ("base_key" IS NULL OR "base_key" ~ '^[A-G](#|b)?m?$'),
    CONSTRAINT "worship_song_tablatures_display_order_check" CHECK ("display_order" >= 0),
    CONSTRAINT "worship_song_tablatures_custom_part_label_check" CHECK ("part" <> 'CUSTOM' OR ("part_label" IS NOT NULL AND length(trim("part_label")) > 0)),
    CONSTRAINT "worship_song_tablatures_content_check" CHECK (jsonb_typeof("content") = 'object'),
    CONSTRAINT "worship_song_tablatures_instrument_tuning_check" CHECK (NOT ("instrument" IN ('BASS_5', 'UKULELE_4') AND "tuning" = 'DROP_D'))
);

-- CreateIndex
CREATE INDEX "worship_song_tablatures_church_id_song_id_display_order_cre_idx" ON "worship_song_tablatures"("church_id", "song_id", "display_order", "created_at");

-- CreateIndex
CREATE INDEX "worship_song_tablatures_song_id_idx" ON "worship_song_tablatures"("song_id");

-- CreateIndex
CREATE INDEX "worship_song_tablatures_created_by_user_id_idx" ON "worship_song_tablatures"("created_by_user_id");

-- CreateIndex
CREATE INDEX "worship_song_tablatures_updated_by_user_id_idx" ON "worship_song_tablatures"("updated_by_user_id");

-- AddForeignKey
ALTER TABLE "worship_song_tablatures" ADD CONSTRAINT "worship_song_tablatures_church_id_fkey" FOREIGN KEY ("church_id") REFERENCES "churches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worship_song_tablatures" ADD CONSTRAINT "worship_song_tablatures_song_id_fkey" FOREIGN KEY ("song_id") REFERENCES "worship_songs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worship_song_tablatures" ADD CONSTRAINT "worship_song_tablatures_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worship_song_tablatures" ADD CONSTRAINT "worship_song_tablatures_updated_by_user_id_fkey" FOREIGN KEY ("updated_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Enable Row Level Security (blocks direct PostgREST/Data API access)
ALTER TABLE "public"."worship_song_tablatures" ENABLE ROW LEVEL SECURITY;
