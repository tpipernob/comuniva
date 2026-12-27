-- CreateTable
CREATE TABLE "worship_song_chart_customizations" (
    "id" UUID NOT NULL,
    "church_id" UUID NOT NULL,
    "song_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "base_chart_version" INTEGER NOT NULL,
    "config" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "worship_song_chart_customizations_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "worship_song_chart_customizations_base_chart_version_check" CHECK ("base_chart_version" >= 1),
    CONSTRAINT "worship_song_chart_customizations_config_check" CHECK (jsonb_typeof("config") = 'object')
);

-- CreateIndex
CREATE UNIQUE INDEX "worship_song_chart_customizations_church_id_song_id_user_id_key" ON "worship_song_chart_customizations"("church_id", "song_id", "user_id");

-- CreateIndex
CREATE INDEX "worship_song_chart_customizations_church_id_user_id_idx" ON "worship_song_chart_customizations"("church_id", "user_id");

-- CreateIndex
CREATE INDEX "worship_song_chart_customizations_song_id_idx" ON "worship_song_chart_customizations"("song_id");

-- CreateIndex
CREATE INDEX "worship_song_chart_customizations_user_id_idx" ON "worship_song_chart_customizations"("user_id");

-- AddForeignKey
ALTER TABLE "worship_song_chart_customizations" ADD CONSTRAINT "worship_song_chart_customizations_church_id_fkey" FOREIGN KEY ("church_id") REFERENCES "churches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worship_song_chart_customizations" ADD CONSTRAINT "worship_song_chart_customizations_song_id_fkey" FOREIGN KEY ("song_id") REFERENCES "worship_songs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worship_song_chart_customizations" ADD CONSTRAINT "worship_song_chart_customizations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Enable Row Level Security (blocks direct PostgREST/Data API access)
ALTER TABLE "public"."worship_song_chart_customizations" ENABLE ROW LEVEL SECURITY;
