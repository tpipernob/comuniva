-- Add extensible JSONB preferences column to users (multi-device sync)
ALTER TABLE "users"
  ADD COLUMN "preferences" JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD CONSTRAINT "users_preferences_check" CHECK (jsonb_typeof("preferences") = 'object');
