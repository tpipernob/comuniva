-- CreateEnum
CREATE TYPE "worship_schedule_status" AS ENUM ('COLLECTING', 'PUBLISHED');

-- CreateEnum
CREATE TYPE "worship_slot_gender" AS ENUM ('ANY', 'MALE', 'FEMALE');

-- CreateEnum
CREATE TYPE "worship_constraint_type" AS ENUM ('UNAVAILABLE_SERVICE', 'MAX_SERVICES_PER_MONTH', 'PAIR_WITH_MEMBER');

-- CreateEnum
CREATE TYPE "worship_constraint_severity" AS ENUM ('HARD', 'SOFT');

-- CreateEnum
CREATE TYPE "worship_pair_mode" AS ENUM ('SYMMETRIC', 'DEPENDENCY');

-- CreateTable
CREATE TABLE "worship_default_slots" (
    "id" UUID NOT NULL,
    "church_id" UUID NOT NULL,
    "function_id" UUID NOT NULL,
    "vocal_gender" "worship_slot_gender" NOT NULL DEFAULT 'ANY',
    "required_count" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "worship_default_slots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "worship_schedules" (
    "id" UUID NOT NULL,
    "church_id" UUID NOT NULL,
    "year" INTEGER NOT NULL,
    "month" INTEGER NOT NULL,
    "status" "worship_schedule_status" NOT NULL DEFAULT 'COLLECTING',
    "constraint_deadline_at" TIMESTAMPTZ(6),
    "notes" TEXT,
    "published_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "worship_schedules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "worship_schedule_services" (
    "id" UUID NOT NULL,
    "church_id" UUID NOT NULL,
    "schedule_id" UUID NOT NULL,
    "title" VARCHAR(100) NOT NULL,
    "service_date" DATE NOT NULL,
    "start_time" VARCHAR(5) NOT NULL,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "worship_schedule_services_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "worship_service_slots" (
    "id" UUID NOT NULL,
    "church_id" UUID NOT NULL,
    "service_id" UUID NOT NULL,
    "function_id" UUID NOT NULL,
    "vocal_gender" "worship_slot_gender" NOT NULL DEFAULT 'ANY',
    "required_count" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "worship_service_slots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "worship_schedule_constraints" (
    "id" UUID NOT NULL,
    "church_id" UUID NOT NULL,
    "schedule_id" UUID NOT NULL,
    "team_member_id" UUID NOT NULL,
    "type" "worship_constraint_type" NOT NULL,
    "severity" "worship_constraint_severity" NOT NULL,
    "service_id" UUID,
    "max_services" INTEGER,
    "target_team_member_id" UUID,
    "pair_mode" "worship_pair_mode",
    "reason" VARCHAR(240),
    "created_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "worship_schedule_constraints_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "worship_service_assignments" (
    "id" UUID NOT NULL,
    "church_id" UUID NOT NULL,
    "service_id" UUID NOT NULL,
    "function_id" UUID NOT NULL,
    "team_member_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "worship_service_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "worship_default_slots_church_id_idx" ON "worship_default_slots"("church_id");

-- CreateIndex
CREATE INDEX "worship_default_slots_function_id_idx" ON "worship_default_slots"("function_id");

-- CreateIndex
CREATE UNIQUE INDEX "worship_default_slots_church_id_function_id_vocal_gender_key" ON "worship_default_slots"("church_id", "function_id", "vocal_gender");

-- CreateIndex
CREATE INDEX "worship_schedules_church_id_status_year_month_idx" ON "worship_schedules"("church_id", "status", "year", "month");

-- CreateIndex
CREATE UNIQUE INDEX "worship_schedules_church_id_year_month_key" ON "worship_schedules"("church_id", "year", "month");

-- CreateIndex
CREATE INDEX "worship_schedule_services_church_id_service_date_start_time_idx" ON "worship_schedule_services"("church_id", "service_date", "start_time");

-- CreateIndex
CREATE INDEX "worship_schedule_services_schedule_id_service_date_start_ti_idx" ON "worship_schedule_services"("schedule_id", "service_date", "start_time");

-- CreateIndex
CREATE INDEX "worship_service_slots_church_id_service_id_idx" ON "worship_service_slots"("church_id", "service_id");

-- CreateIndex
CREATE INDEX "worship_service_slots_function_id_idx" ON "worship_service_slots"("function_id");

-- CreateIndex
CREATE UNIQUE INDEX "worship_service_slots_service_id_function_id_vocal_gender_key" ON "worship_service_slots"("service_id", "function_id", "vocal_gender");

-- CreateIndex
CREATE INDEX "worship_schedule_constraints_church_id_schedule_id_team_mem_idx" ON "worship_schedule_constraints"("church_id", "schedule_id", "team_member_id");

-- CreateIndex
CREATE INDEX "worship_schedule_constraints_schedule_id_type_idx" ON "worship_schedule_constraints"("schedule_id", "type");

-- CreateIndex
CREATE INDEX "worship_schedule_constraints_service_id_idx" ON "worship_schedule_constraints"("service_id");

-- CreateIndex
CREATE INDEX "worship_schedule_constraints_target_team_member_id_idx" ON "worship_schedule_constraints"("target_team_member_id");

-- CreateIndex
CREATE INDEX "worship_schedule_constraints_created_by_user_id_idx" ON "worship_schedule_constraints"("created_by_user_id");

-- CreateIndex
CREATE INDEX "worship_service_assignments_church_id_service_id_idx" ON "worship_service_assignments"("church_id", "service_id");

-- CreateIndex
CREATE INDEX "worship_service_assignments_team_member_id_idx" ON "worship_service_assignments"("team_member_id");

-- CreateIndex
CREATE INDEX "worship_service_assignments_function_id_idx" ON "worship_service_assignments"("function_id");

-- CreateIndex
CREATE UNIQUE INDEX "worship_service_assignments_service_id_function_id_team_mem_key" ON "worship_service_assignments"("service_id", "function_id", "team_member_id");

-- AddForeignKey
ALTER TABLE "worship_default_slots" ADD CONSTRAINT "worship_default_slots_church_id_fkey" FOREIGN KEY ("church_id") REFERENCES "churches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worship_default_slots" ADD CONSTRAINT "worship_default_slots_function_id_fkey" FOREIGN KEY ("function_id") REFERENCES "worship_functions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worship_schedules" ADD CONSTRAINT "worship_schedules_church_id_fkey" FOREIGN KEY ("church_id") REFERENCES "churches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worship_schedule_services" ADD CONSTRAINT "worship_schedule_services_church_id_fkey" FOREIGN KEY ("church_id") REFERENCES "churches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worship_schedule_services" ADD CONSTRAINT "worship_schedule_services_schedule_id_fkey" FOREIGN KEY ("schedule_id") REFERENCES "worship_schedules"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worship_service_slots" ADD CONSTRAINT "worship_service_slots_church_id_fkey" FOREIGN KEY ("church_id") REFERENCES "churches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worship_service_slots" ADD CONSTRAINT "worship_service_slots_service_id_fkey" FOREIGN KEY ("service_id") REFERENCES "worship_schedule_services"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worship_service_slots" ADD CONSTRAINT "worship_service_slots_function_id_fkey" FOREIGN KEY ("function_id") REFERENCES "worship_functions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worship_schedule_constraints" ADD CONSTRAINT "worship_schedule_constraints_church_id_fkey" FOREIGN KEY ("church_id") REFERENCES "churches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worship_schedule_constraints" ADD CONSTRAINT "worship_schedule_constraints_schedule_id_fkey" FOREIGN KEY ("schedule_id") REFERENCES "worship_schedules"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worship_schedule_constraints" ADD CONSTRAINT "worship_schedule_constraints_team_member_id_fkey" FOREIGN KEY ("team_member_id") REFERENCES "worship_team_members"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worship_schedule_constraints" ADD CONSTRAINT "worship_schedule_constraints_service_id_fkey" FOREIGN KEY ("service_id") REFERENCES "worship_schedule_services"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worship_schedule_constraints" ADD CONSTRAINT "worship_schedule_constraints_target_team_member_id_fkey" FOREIGN KEY ("target_team_member_id") REFERENCES "worship_team_members"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worship_schedule_constraints" ADD CONSTRAINT "worship_schedule_constraints_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worship_service_assignments" ADD CONSTRAINT "worship_service_assignments_church_id_fkey" FOREIGN KEY ("church_id") REFERENCES "churches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worship_service_assignments" ADD CONSTRAINT "worship_service_assignments_service_id_fkey" FOREIGN KEY ("service_id") REFERENCES "worship_schedule_services"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worship_service_assignments" ADD CONSTRAINT "worship_service_assignments_function_id_fkey" FOREIGN KEY ("function_id") REFERENCES "worship_functions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worship_service_assignments" ADD CONSTRAINT "worship_service_assignments_team_member_id_fkey" FOREIGN KEY ("team_member_id") REFERENCES "worship_team_members"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Structural integrity CHECK constraints
ALTER TABLE "public"."worship_schedules"
  ADD CONSTRAINT "worship_schedules_year_check"
  CHECK ("year" BETWEEN 2020 AND 2100);

ALTER TABLE "public"."worship_schedules"
  ADD CONSTRAINT "worship_schedules_month_check"
  CHECK ("month" BETWEEN 1 AND 12);

ALTER TABLE "public"."worship_schedule_services"
  ADD CONSTRAINT "worship_schedule_services_start_time_check"
  CHECK ("start_time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');

ALTER TABLE "public"."worship_default_slots"
  ADD CONSTRAINT "worship_default_slots_required_count_check"
  CHECK ("required_count" BETWEEN 0 AND 20);

ALTER TABLE "public"."worship_service_slots"
  ADD CONSTRAINT "worship_service_slots_required_count_check"
  CHECK ("required_count" BETWEEN 0 AND 20);

ALTER TABLE "public"."worship_schedule_constraints"
  ADD CONSTRAINT "worship_schedule_constraints_type_payload_check"
  CHECK (
    (
      "type" = 'UNAVAILABLE_SERVICE'
      AND "service_id" IS NOT NULL
      AND "max_services" IS NULL
      AND "target_team_member_id" IS NULL
      AND "pair_mode" IS NULL
    )
    OR (
      "type" = 'MAX_SERVICES_PER_MONTH'
      AND "service_id" IS NULL
      AND "max_services" IS NOT NULL
      AND "max_services" BETWEEN 0 AND 31
      AND "target_team_member_id" IS NULL
      AND "pair_mode" IS NULL
    )
    OR (
      "type" = 'PAIR_WITH_MEMBER'
      AND "service_id" IS NULL
      AND "max_services" IS NULL
      AND "target_team_member_id" IS NOT NULL
      AND "target_team_member_id" <> "team_member_id"
      AND "pair_mode" IS NOT NULL
    )
  );

-- Partial unique indexes preventing duplicate constraints per type
CREATE UNIQUE INDEX "worship_constraints_unavail_unique"
  ON "public"."worship_schedule_constraints" ("schedule_id", "team_member_id", "service_id")
  WHERE "type" = 'UNAVAILABLE_SERVICE';

CREATE UNIQUE INDEX "worship_constraints_max_unique"
  ON "public"."worship_schedule_constraints" ("schedule_id", "team_member_id")
  WHERE "type" = 'MAX_SERVICES_PER_MONTH';

CREATE UNIQUE INDEX "worship_constraints_pair_unique"
  ON "public"."worship_schedule_constraints" ("schedule_id", "team_member_id", "target_team_member_id")
  WHERE "type" = 'PAIR_WITH_MEMBER';

-- Enable Row Level Security on all public tables (blocks direct PostgREST/Data API access)
ALTER TABLE "public"."worship_default_slots" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."worship_schedules" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."worship_schedule_services" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."worship_service_slots" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."worship_schedule_constraints" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."worship_service_assignments" ENABLE ROW LEVEL SECURITY;
