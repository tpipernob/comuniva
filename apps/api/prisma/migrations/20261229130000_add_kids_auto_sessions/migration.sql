-- CreateEnum
CREATE TYPE "public"."kids_session_close_reason" AS ENUM ('MANUAL', 'AUTO_ON_TIME', 'AUTO_AFTER_LAST_CHECKOUT', 'AUTO_SAFETY_CAP');

-- CreateTable
CREATE TABLE "public"."kids_service_schedules" (
    "id" UUID NOT NULL,
    "church_id" UUID NOT NULL,
    "title" VARCHAR(100) NOT NULL,
    "day_of_week" SMALLINT NOT NULL,
    "start_time" VARCHAR(5) NOT NULL,
    "open_minutes_before" SMALLINT NOT NULL DEFAULT 30,
    "auto_close_time" VARCHAR(5) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "display_order" SMALLINT NOT NULL DEFAULT 0,
    "notes" VARCHAR(500),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "kids_service_schedules_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "kids_service_schedules_day_of_week_check" CHECK ("day_of_week" BETWEEN 0 AND 6),
    CONSTRAINT "kids_service_schedules_open_minutes_before_check" CHECK ("open_minutes_before" BETWEEN 0 AND 180),
    CONSTRAINT "kids_service_schedules_display_order_check" CHECK ("display_order" BETWEEN 0 AND 999),
    CONSTRAINT "kids_service_schedules_start_time_check" CHECK ("start_time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
    CONSTRAINT "kids_service_schedules_auto_close_time_check" CHECK ("auto_close_time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
    CONSTRAINT "kids_service_schedules_window_check" CHECK ("auto_close_time" > "start_time")
);

-- CreateIndex
CREATE INDEX "kids_service_schedules_church_id_is_active_day_of_week_star_idx"
  ON "public"."kids_service_schedules" ("church_id", "is_active", "day_of_week", "start_time");

-- AddForeignKey
ALTER TABLE "public"."kids_service_schedules"
  ADD CONSTRAINT "kids_service_schedules_church_id_fkey"
  FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

-- Enable Row Level Security (blocks direct PostgREST/Data API access)
ALTER TABLE "public"."kids_service_schedules" ENABLE ROW LEVEL SECURITY;

-- AlterTable (additive columns on kids_checkin_sessions)
ALTER TABLE "public"."kids_checkin_sessions"
  ADD COLUMN "schedule_id" UUID,
  ADD COLUMN "auto_close_time" VARCHAR(5),
  ADD COLUMN "scheduled_close_at" TIMESTAMPTZ(6),
  ADD COLUMN "safety_close_at" TIMESTAMPTZ(6),
  ADD COLUMN "opened_automatically" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "close_reason" "public"."kids_session_close_reason",
  ADD COLUMN "is_hidden_from_history" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "extended_minutes_total" SMALLINT NOT NULL DEFAULT 0;

-- AddConstraints on kids_checkin_sessions
ALTER TABLE "public"."kids_checkin_sessions"
  ADD CONSTRAINT "kids_checkin_sessions_auto_close_time_check"
    CHECK ("auto_close_time" IS NULL OR "auto_close_time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  ADD CONSTRAINT "kids_checkin_sessions_safety_close_check"
    CHECK ("safety_close_at" IS NULL OR "scheduled_close_at" IS NULL OR "safety_close_at" >= "scheduled_close_at"),
  ADD CONSTRAINT "kids_checkin_sessions_extended_minutes_check"
    CHECK ("extended_minutes_total" >= 0);

-- AddForeignKey
ALTER TABLE "public"."kids_checkin_sessions"
  ADD CONSTRAINT "kids_checkin_sessions_schedule_id_fkey"
  FOREIGN KEY ("schedule_id") REFERENCES "public"."kids_service_schedules"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateIndex
CREATE INDEX "kids_checkin_sessions_schedule_id_idx"
  ON "public"."kids_checkin_sessions" ("schedule_id");

-- CreateIndex (unique occurrence per church, schedule and local date)
CREATE UNIQUE INDEX "kids_checkin_sessions_schedule_date_uidx"
  ON "public"."kids_checkin_sessions" ("church_id", "schedule_id", "session_date")
  WHERE "schedule_id" IS NOT NULL;

-- CreateIndex (fast lookup of open sessions pending automatic close)
CREATE INDEX "kids_checkin_sessions_open_auto_close_idx"
  ON "public"."kids_checkin_sessions" ("church_id", "scheduled_close_at")
  WHERE "status" = 'OPEN' AND "scheduled_close_at" IS NOT NULL;
