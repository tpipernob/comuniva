-- Drop legacy chord_chart_url and lyrics columns now unified into worship_song_charts
ALTER TABLE "public"."worship_songs"
  DROP CONSTRAINT IF EXISTS "worship_songs_chord_chart_url_check",
  DROP COLUMN IF EXISTS "chord_chart_url",
  DROP COLUMN IF EXISTS "lyrics";
