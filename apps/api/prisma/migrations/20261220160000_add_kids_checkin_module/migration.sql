-- CreateEnum
CREATE TYPE "kids_team_role" AS ENUM ('LEADER', 'VOLUNTEER', 'MEDIA');

-- CreateEnum
CREATE TYPE "kids_alert_display_mode" AS ENUM ('CODE_ONLY', 'CODE_AND_FIRST_NAME');

-- CreateEnum
CREATE TYPE "kids_session_status" AS ENUM ('OPEN', 'CLOSED');

-- CreateEnum
CREATE TYPE "kids_checkin_status" AS ENUM ('CHECKED_IN', 'CHECKED_OUT', 'CANCELLED');

-- CreateEnum
CREATE TYPE "kids_alert_reason" AS ENUM ('CRYING', 'DIAPER_BATHROOM', 'FEEDING', 'HEALTH_URGENT', 'OTHER');

-- CreateEnum
CREATE TYPE "kids_alert_status" AS ENUM ('PENDING', 'DISPLAYED', 'RESOLVED', 'CANCELLED');

-- CreateTable
CREATE TABLE "kids_church_settings" (
    "id" UUID NOT NULL,
    "church_id" UUID NOT NULL,
    "alert_display_mode" "kids_alert_display_mode" NOT NULL DEFAULT 'CODE_ONLY',
    "alert_prefix" VARCHAR(60) NOT NULL DEFAULT 'Ministério Infantil',
    "alert_default_duration_seconds" INTEGER NOT NULL DEFAULT 20,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "kids_church_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "kids_team_members" (
    "id" UUID NOT NULL,
    "church_id" UUID NOT NULL,
    "person_id" UUID NOT NULL,
    "role" "kids_team_role" NOT NULL DEFAULT 'VOLUNTEER',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "kids_team_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "kids_rooms" (
    "id" UUID NOT NULL,
    "church_id" UUID NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "slug" VARCHAR(80) NOT NULL,
    "min_age_years" INTEGER NOT NULL,
    "max_age_years" INTEGER NOT NULL,
    "display_order" INTEGER NOT NULL DEFAULT 0,
    "capacity" INTEGER,
    "notes" VARCHAR(240),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "kids_rooms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "kids_child_profiles" (
    "id" UUID NOT NULL,
    "church_id" UUID NOT NULL,
    "child_person_id" UUID NOT NULL,
    "allergies" VARCHAR(400),
    "medical_notes" VARCHAR(400),
    "special_needs" VARCHAR(400),
    "default_room_id" UUID,
    "internal_notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "kids_child_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "kids_checkin_sessions" (
    "id" UUID NOT NULL,
    "church_id" UUID NOT NULL,
    "title" VARCHAR(100) NOT NULL,
    "session_date" DATE NOT NULL,
    "start_time" VARCHAR(5),
    "status" "kids_session_status" NOT NULL DEFAULT 'OPEN',
    "next_pickup_number" INTEGER NOT NULL DEFAULT 1,
    "notes" TEXT,
    "opened_by_user_id" UUID,
    "closed_at" TIMESTAMPTZ(6),
    "closed_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "kids_checkin_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "kids_checkins" (
    "id" UUID NOT NULL,
    "church_id" UUID NOT NULL,
    "session_id" UUID NOT NULL,
    "child_person_id" UUID NOT NULL,
    "room_id" UUID NOT NULL,
    "pickup_number" INTEGER NOT NULL,
    "pickup_code" VARCHAR(12) NOT NULL,
    "status" "kids_checkin_status" NOT NULL DEFAULT 'CHECKED_IN',
    "dropped_off_by_person_id" UUID,
    "dropped_off_by_name" VARCHAR(120),
    "checked_in_by_user_id" UUID,
    "checked_in_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "checked_out_by_person_id" UUID,
    "checked_out_by_name" VARCHAR(120),
    "checked_out_by_user_id" UUID,
    "checked_out_at" TIMESTAMPTZ(6),
    "checkin_notes" VARCHAR(240),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "kids_checkins_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "kids_parent_alerts" (
    "id" UUID NOT NULL,
    "church_id" UUID NOT NULL,
    "session_id" UUID NOT NULL,
    "checkin_id" UUID NOT NULL,
    "room_id" UUID NOT NULL,
    "pickup_code" VARCHAR(12) NOT NULL,
    "reason" "kids_alert_reason" NOT NULL DEFAULT 'OTHER',
    "internal_note" VARCHAR(200),
    "display_message" VARCHAR(240) NOT NULL,
    "display_mode_snapshot" "kids_alert_display_mode" NOT NULL,
    "duration_seconds" INTEGER NOT NULL,
    "status" "kids_alert_status" NOT NULL DEFAULT 'PENDING',
    "triggered_by_user_id" UUID,
    "triggered_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "displayed_at" TIMESTAMPTZ(6),
    "displayed_by_source" VARCHAR(40),
    "resolved_at" TIMESTAMPTZ(6),
    "resolved_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "kids_parent_alerts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "kids_church_settings_church_id_key" ON "kids_church_settings"("church_id");

-- CreateIndex
CREATE INDEX "kids_team_members_church_id_is_active_idx" ON "kids_team_members"("church_id", "is_active");
CREATE INDEX "kids_team_members_person_id_idx" ON "kids_team_members"("person_id");
CREATE UNIQUE INDEX "kids_team_members_church_id_person_id_key" ON "kids_team_members"("church_id", "person_id");

-- CreateIndex
CREATE INDEX "kids_rooms_church_id_is_active_display_order_min_age_years__idx" ON "kids_rooms"("church_id", "is_active", "display_order", "min_age_years", "name");
CREATE UNIQUE INDEX "kids_rooms_church_id_slug_key" ON "kids_rooms"("church_id", "slug");

-- CreateIndex
CREATE INDEX "kids_child_profiles_child_person_id_idx" ON "kids_child_profiles"("child_person_id");
CREATE INDEX "kids_child_profiles_default_room_id_idx" ON "kids_child_profiles"("default_room_id");
CREATE UNIQUE INDEX "kids_child_profiles_church_id_child_person_id_key" ON "kids_child_profiles"("church_id", "child_person_id");

-- CreateIndex
CREATE INDEX "kids_checkin_sessions_church_id_status_session_date_created_idx" ON "kids_checkin_sessions"("church_id", "status", "session_date", "created_at");
CREATE INDEX "kids_checkin_sessions_opened_by_user_id_idx" ON "kids_checkin_sessions"("opened_by_user_id");
CREATE INDEX "kids_checkin_sessions_closed_by_user_id_idx" ON "kids_checkin_sessions"("closed_by_user_id");

-- CreateIndex
CREATE INDEX "kids_checkins_church_id_session_id_status_room_id_idx" ON "kids_checkins"("church_id", "session_id", "status", "room_id");
CREATE INDEX "kids_checkins_church_id_child_person_id_checked_in_at_idx" ON "kids_checkins"("church_id", "child_person_id", "checked_in_at");
CREATE INDEX "kids_checkins_session_id_idx" ON "kids_checkins"("session_id");
CREATE INDEX "kids_checkins_child_person_id_idx" ON "kids_checkins"("child_person_id");
CREATE INDEX "kids_checkins_room_id_idx" ON "kids_checkins"("room_id");
CREATE INDEX "kids_checkins_dropped_off_by_person_id_idx" ON "kids_checkins"("dropped_off_by_person_id");
CREATE INDEX "kids_checkins_checked_in_by_user_id_idx" ON "kids_checkins"("checked_in_by_user_id");
CREATE INDEX "kids_checkins_checked_out_by_person_id_idx" ON "kids_checkins"("checked_out_by_person_id");
CREATE INDEX "kids_checkins_checked_out_by_user_id_idx" ON "kids_checkins"("checked_out_by_user_id");
CREATE UNIQUE INDEX "kids_checkins_session_id_pickup_number_key" ON "kids_checkins"("session_id", "pickup_number");

-- Partial unique index preventing simultaneous active check-ins for the same child in a session
CREATE UNIQUE INDEX "kids_checkins_active_session_child_uidx"
  ON "public"."kids_checkins" ("session_id", "child_person_id")
  WHERE "status" = 'CHECKED_IN';

-- CreateIndex
CREATE INDEX "kids_parent_alerts_church_id_status_triggered_at_idx" ON "kids_parent_alerts"("church_id", "status", "triggered_at");
CREATE INDEX "kids_parent_alerts_session_id_status_triggered_at_idx" ON "kids_parent_alerts"("session_id", "status", "triggered_at");
CREATE INDEX "kids_parent_alerts_checkin_id_triggered_at_idx" ON "kids_parent_alerts"("checkin_id", "triggered_at");
CREATE INDEX "kids_parent_alerts_room_id_idx" ON "kids_parent_alerts"("room_id");
CREATE INDEX "kids_parent_alerts_triggered_by_user_id_idx" ON "kids_parent_alerts"("triggered_by_user_id");
CREATE INDEX "kids_parent_alerts_resolved_by_user_id_idx" ON "kids_parent_alerts"("resolved_by_user_id");

-- AddForeignKey
ALTER TABLE "kids_church_settings" ADD CONSTRAINT "kids_church_settings_church_id_fkey" FOREIGN KEY ("church_id") REFERENCES "churches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "kids_team_members" ADD CONSTRAINT "kids_team_members_church_id_fkey" FOREIGN KEY ("church_id") REFERENCES "churches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "kids_team_members" ADD CONSTRAINT "kids_team_members_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "people"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "kids_rooms" ADD CONSTRAINT "kids_rooms_church_id_fkey" FOREIGN KEY ("church_id") REFERENCES "churches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "kids_child_profiles" ADD CONSTRAINT "kids_child_profiles_church_id_fkey" FOREIGN KEY ("church_id") REFERENCES "churches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "kids_child_profiles" ADD CONSTRAINT "kids_child_profiles_child_person_id_fkey" FOREIGN KEY ("child_person_id") REFERENCES "people"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "kids_child_profiles" ADD CONSTRAINT "kids_child_profiles_default_room_id_fkey" FOREIGN KEY ("default_room_id") REFERENCES "kids_rooms"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "kids_checkin_sessions" ADD CONSTRAINT "kids_checkin_sessions_church_id_fkey" FOREIGN KEY ("church_id") REFERENCES "churches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "kids_checkin_sessions" ADD CONSTRAINT "kids_checkin_sessions_opened_by_user_id_fkey" FOREIGN KEY ("opened_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "kids_checkin_sessions" ADD CONSTRAINT "kids_checkin_sessions_closed_by_user_id_fkey" FOREIGN KEY ("closed_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "kids_checkins" ADD CONSTRAINT "kids_checkins_church_id_fkey" FOREIGN KEY ("church_id") REFERENCES "churches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "kids_checkins" ADD CONSTRAINT "kids_checkins_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "kids_checkin_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "kids_checkins" ADD CONSTRAINT "kids_checkins_child_person_id_fkey" FOREIGN KEY ("child_person_id") REFERENCES "people"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "kids_checkins" ADD CONSTRAINT "kids_checkins_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "kids_rooms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "kids_checkins" ADD CONSTRAINT "kids_checkins_dropped_off_by_person_id_fkey" FOREIGN KEY ("dropped_off_by_person_id") REFERENCES "people"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "kids_checkins" ADD CONSTRAINT "kids_checkins_checked_in_by_user_id_fkey" FOREIGN KEY ("checked_in_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "kids_checkins" ADD CONSTRAINT "kids_checkins_checked_out_by_person_id_fkey" FOREIGN KEY ("checked_out_by_person_id") REFERENCES "people"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "kids_checkins" ADD CONSTRAINT "kids_checkins_checked_out_by_user_id_fkey" FOREIGN KEY ("checked_out_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "kids_parent_alerts" ADD CONSTRAINT "kids_parent_alerts_church_id_fkey" FOREIGN KEY ("church_id") REFERENCES "churches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "kids_parent_alerts" ADD CONSTRAINT "kids_parent_alerts_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "kids_checkin_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "kids_parent_alerts" ADD CONSTRAINT "kids_parent_alerts_checkin_id_fkey" FOREIGN KEY ("checkin_id") REFERENCES "kids_checkins"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "kids_parent_alerts" ADD CONSTRAINT "kids_parent_alerts_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "kids_rooms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "kids_parent_alerts" ADD CONSTRAINT "kids_parent_alerts_triggered_by_user_id_fkey" FOREIGN KEY ("triggered_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "kids_parent_alerts" ADD CONSTRAINT "kids_parent_alerts_resolved_by_user_id_fkey" FOREIGN KEY ("resolved_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Structural integrity CHECK constraints
ALTER TABLE "public"."kids_church_settings"
  ADD CONSTRAINT "kids_church_settings_duration_check"
  CHECK ("alert_default_duration_seconds" BETWEEN 5 AND 120);

ALTER TABLE "public"."kids_rooms"
  ADD CONSTRAINT "kids_rooms_age_range_check"
  CHECK ("min_age_years" >= 0 AND "max_age_years" >= "min_age_years" AND "max_age_years" <= 18);

ALTER TABLE "public"."kids_rooms"
  ADD CONSTRAINT "kids_rooms_capacity_check"
  CHECK ("capacity" IS NULL OR "capacity" >= 1);

ALTER TABLE "public"."kids_checkin_sessions"
  ADD CONSTRAINT "kids_checkin_sessions_next_pickup_number_check"
  CHECK ("next_pickup_number" >= 1);

ALTER TABLE "public"."kids_checkins"
  ADD CONSTRAINT "kids_checkins_pickup_number_check"
  CHECK ("pickup_number" >= 1);

ALTER TABLE "public"."kids_parent_alerts"
  ADD CONSTRAINT "kids_parent_alerts_duration_check"
  CHECK ("duration_seconds" BETWEEN 5 AND 120);

-- Enable Row Level Security on all 7 public kids_* tables (blocks direct PostgREST/Data API access)
ALTER TABLE "public"."kids_church_settings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."kids_team_members" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."kids_rooms" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."kids_child_profiles" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."kids_checkin_sessions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."kids_checkins" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."kids_parent_alerts" ENABLE ROW LEVEL SECURITY;
