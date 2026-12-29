-- CreateEnum
CREATE TYPE "public"."kids_annual_schedule_status" AS ENUM ('DRAFT', 'PUBLISHED');

-- CreateEnum
CREATE TYPE "public"."kids_rotation_occurrence_status" AS ENUM ('SCHEDULED', 'NO_KIDS');

-- CreateEnum
CREATE TYPE "public"."kids_lesson_material_status" AS ENUM ('PENDING', 'DELIVERED');

-- CreateTable
CREATE TABLE "public"."kids_annual_schedules" (
    "id" UUID NOT NULL,
    "church_id" UUID NOT NULL,
    "year" SMALLINT NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "status" "public"."kids_annual_schedule_status" NOT NULL DEFAULT 'DRAFT',
    "notes" TEXT,
    "published_at" TIMESTAMPTZ(6),
    "created_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "kids_annual_schedules_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "kids_annual_schedules_year_check" CHECK ("year" BETWEEN 2020 AND 2100)
);

-- CreateTable
CREATE TABLE "public"."kids_rotation_teams" (
    "id" UUID NOT NULL,
    "church_id" UUID NOT NULL,
    "annual_schedule_id" UUID NOT NULL,
    "name" VARCHAR(60) NOT NULL,
    "color_hex" VARCHAR(7) NOT NULL,
    "rotation_order" SMALLINT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "kids_rotation_teams_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "kids_rotation_teams_color_hex_check" CHECK ("color_hex" ~ '^#[0-9A-Fa-f]{6}$'),
    CONSTRAINT "kids_rotation_teams_rotation_order_check" CHECK ("rotation_order" BETWEEN 0 AND 99)
);

-- CreateTable
CREATE TABLE "public"."kids_rotation_team_members" (
    "id" UUID NOT NULL,
    "church_id" UUID NOT NULL,
    "annual_schedule_id" UUID NOT NULL,
    "team_id" UUID NOT NULL,
    "room_id" UUID NOT NULL,
    "kids_team_member_id" UUID NOT NULL,
    "display_order" SMALLINT NOT NULL DEFAULT 0,
    "notes" VARCHAR(200),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "kids_rotation_team_members_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "kids_rotation_team_members_display_order_check" CHECK ("display_order" BETWEEN 0 AND 999)
);

-- CreateTable
CREATE TABLE "public"."kids_schedule_occurrences" (
    "id" UUID NOT NULL,
    "church_id" UUID NOT NULL,
    "annual_schedule_id" UUID NOT NULL,
    "service_date" DATE NOT NULL,
    "start_time" VARCHAR(5),
    "title" VARCHAR(100) NOT NULL,
    "team_id" UUID,
    "status" "public"."kids_rotation_occurrence_status" NOT NULL DEFAULT 'SCHEDULED',
    "is_extra_service" BOOLEAN NOT NULL DEFAULT false,
    "is_team_override" BOOLEAN NOT NULL DEFAULT false,
    "notes" VARCHAR(300),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "kids_schedule_occurrences_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "kids_schedule_occurrences_start_time_check" CHECK ("start_time" IS NULL OR "start_time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
    CONSTRAINT "kids_schedule_occurrences_status_team_check" CHECK (("status" = 'NO_KIDS' AND "team_id" IS NULL) OR ("status" = 'SCHEDULED' AND "team_id" IS NOT NULL))
);

-- CreateTable
CREATE TABLE "public"."kids_schedule_room_lessons" (
    "id" UUID NOT NULL,
    "church_id" UUID NOT NULL,
    "occurrence_id" UUID NOT NULL,
    "room_id" UUID NOT NULL,
    "lesson_title" VARCHAR(160),
    "material_status" "public"."kids_lesson_material_status" NOT NULL DEFAULT 'PENDING',
    "material_delivered_at" TIMESTAMPTZ(6),
    "material_notes" VARCHAR(400),
    "material_url" TEXT,
    "updated_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "kids_schedule_room_lessons_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "kids_annual_schedules_church_id_year_key"
  ON "public"."kids_annual_schedules" ("church_id", "year");
CREATE INDEX "kids_annual_schedules_church_id_status_year_idx"
  ON "public"."kids_annual_schedules" ("church_id", "status", "year");
CREATE INDEX "kids_annual_schedules_created_by_user_id_idx"
  ON "public"."kids_annual_schedules" ("created_by_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "kids_rotation_teams_annual_schedule_id_name_key"
  ON "public"."kids_rotation_teams" ("annual_schedule_id", "name");
CREATE INDEX "kids_rotation_teams_church_id_annual_schedule_id_rotation_o_idx"
  ON "public"."kids_rotation_teams" ("church_id", "annual_schedule_id", "rotation_order");
CREATE INDEX "kids_rotation_teams_annual_schedule_id_idx"
  ON "public"."kids_rotation_teams" ("annual_schedule_id");

-- CreateIndex
CREATE UNIQUE INDEX "kids_rotation_team_members_team_id_room_id_kids_team_member_key"
  ON "public"."kids_rotation_team_members" ("team_id", "room_id", "kids_team_member_id");
CREATE INDEX "kids_rotation_team_members_church_id_annual_schedule_id_idx"
  ON "public"."kids_rotation_team_members" ("church_id", "annual_schedule_id");
CREATE INDEX "kids_rotation_team_members_team_id_room_id_display_order_idx"
  ON "public"."kids_rotation_team_members" ("team_id", "room_id", "display_order");
CREATE INDEX "kids_rotation_team_members_room_id_idx"
  ON "public"."kids_rotation_team_members" ("room_id");
CREATE INDEX "kids_rotation_team_members_kids_team_member_id_idx"
  ON "public"."kids_rotation_team_members" ("kids_team_member_id");

-- CreateIndex (expression unique index handles NULL start_time safely)
CREATE UNIQUE INDEX "kids_schedule_occurrences_schedule_date_time_uidx"
  ON "public"."kids_schedule_occurrences" ("annual_schedule_id", "service_date", COALESCE("start_time", ''));
CREATE INDEX "kids_schedule_occurrences_church_id_service_date_idx"
  ON "public"."kids_schedule_occurrences" ("church_id", "service_date");
CREATE INDEX "kids_schedule_occurrences_annual_schedule_id_service_date_idx"
  ON "public"."kids_schedule_occurrences" ("annual_schedule_id", "service_date");
CREATE INDEX "kids_schedule_occurrences_team_id_idx"
  ON "public"."kids_schedule_occurrences" ("team_id");

-- CreateIndex
CREATE UNIQUE INDEX "kids_schedule_room_lessons_occurrence_id_room_id_key"
  ON "public"."kids_schedule_room_lessons" ("occurrence_id", "room_id");
CREATE INDEX "kids_schedule_room_lessons_church_id_room_id_idx"
  ON "public"."kids_schedule_room_lessons" ("church_id", "room_id");
CREATE INDEX "kids_schedule_room_lessons_occurrence_id_idx"
  ON "public"."kids_schedule_room_lessons" ("occurrence_id");
CREATE INDEX "kids_schedule_room_lessons_room_id_idx"
  ON "public"."kids_schedule_room_lessons" ("room_id");
CREATE INDEX "kids_schedule_room_lessons_updated_by_user_id_idx"
  ON "public"."kids_schedule_room_lessons" ("updated_by_user_id");

-- AddForeignKey
ALTER TABLE "public"."kids_annual_schedules"
  ADD CONSTRAINT "kids_annual_schedules_church_id_fkey"
  FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "public"."kids_annual_schedules"
  ADD CONSTRAINT "kids_annual_schedules_created_by_user_id_fkey"
  FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."kids_rotation_teams"
  ADD CONSTRAINT "kids_rotation_teams_church_id_fkey"
  FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "public"."kids_rotation_teams"
  ADD CONSTRAINT "kids_rotation_teams_annual_schedule_id_fkey"
  FOREIGN KEY ("annual_schedule_id") REFERENCES "public"."kids_annual_schedules"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."kids_rotation_team_members"
  ADD CONSTRAINT "kids_rotation_team_members_church_id_fkey"
  FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "public"."kids_rotation_team_members"
  ADD CONSTRAINT "kids_rotation_team_members_annual_schedule_id_fkey"
  FOREIGN KEY ("annual_schedule_id") REFERENCES "public"."kids_annual_schedules"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "public"."kids_rotation_team_members"
  ADD CONSTRAINT "kids_rotation_team_members_team_id_fkey"
  FOREIGN KEY ("team_id") REFERENCES "public"."kids_rotation_teams"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "public"."kids_rotation_team_members"
  ADD CONSTRAINT "kids_rotation_team_members_room_id_fkey"
  FOREIGN KEY ("room_id") REFERENCES "public"."kids_rooms"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "public"."kids_rotation_team_members"
  ADD CONSTRAINT "kids_rotation_team_members_kids_team_member_id_fkey"
  FOREIGN KEY ("kids_team_member_id") REFERENCES "public"."kids_team_members"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."kids_schedule_occurrences"
  ADD CONSTRAINT "kids_schedule_occurrences_church_id_fkey"
  FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "public"."kids_schedule_occurrences"
  ADD CONSTRAINT "kids_schedule_occurrences_annual_schedule_id_fkey"
  FOREIGN KEY ("annual_schedule_id") REFERENCES "public"."kids_annual_schedules"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "public"."kids_schedule_occurrences"
  ADD CONSTRAINT "kids_schedule_occurrences_team_id_fkey"
  FOREIGN KEY ("team_id") REFERENCES "public"."kids_rotation_teams"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."kids_schedule_room_lessons"
  ADD CONSTRAINT "kids_schedule_room_lessons_church_id_fkey"
  FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "public"."kids_schedule_room_lessons"
  ADD CONSTRAINT "kids_schedule_room_lessons_occurrence_id_fkey"
  FOREIGN KEY ("occurrence_id") REFERENCES "public"."kids_schedule_occurrences"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "public"."kids_schedule_room_lessons"
  ADD CONSTRAINT "kids_schedule_room_lessons_room_id_fkey"
  FOREIGN KEY ("room_id") REFERENCES "public"."kids_rooms"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "public"."kids_schedule_room_lessons"
  ADD CONSTRAINT "kids_schedule_room_lessons_updated_by_user_id_fkey"
  FOREIGN KEY ("updated_by_user_id") REFERENCES "public"."users"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

-- Enable Row Level Security (blocks direct PostgREST/Data API access)
ALTER TABLE "public"."kids_annual_schedules" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."kids_rotation_teams" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."kids_rotation_team_members" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."kids_schedule_occurrences" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."kids_schedule_room_lessons" ENABLE ROW LEVEL SECURITY;
