-- CreateEnum
CREATE TYPE "worship_function_category" AS ENUM ('MINISTER', 'VOCAL', 'INSTRUMENT', 'SUPPORT');

-- CreateEnum
CREATE TYPE "worship_team_role" AS ENUM ('LEADER', 'MINISTER', 'MEMBER');

-- CreateEnum
CREATE TYPE "worship_skill_priority" AS ENUM ('PRIMARY', 'SECONDARY');

-- CreateTable
CREATE TABLE "worship_functions" (
    "id" UUID NOT NULL,
    "church_id" UUID NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "slug" VARCHAR(80) NOT NULL,
    "category" "worship_function_category" NOT NULL,
    "display_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "worship_functions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "worship_team_members" (
    "id" UUID NOT NULL,
    "church_id" UUID NOT NULL,
    "person_id" UUID NOT NULL,
    "role" "worship_team_role" NOT NULL DEFAULT 'MEMBER',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "worship_team_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "worship_member_skills" (
    "id" UUID NOT NULL,
    "church_id" UUID NOT NULL,
    "team_member_id" UUID NOT NULL,
    "function_id" UUID NOT NULL,
    "priority" "worship_skill_priority" NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "worship_member_skills_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "worship_member_allowed_combinations" (
    "id" UUID NOT NULL,
    "church_id" UUID NOT NULL,
    "team_member_id" UUID NOT NULL,
    "function_a_id" UUID NOT NULL,
    "function_b_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "worship_member_allowed_combinations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "worship_functions_church_id_is_active_display_order_name_idx" ON "worship_functions"("church_id", "is_active", "display_order", "name");

-- CreateIndex
CREATE UNIQUE INDEX "worship_functions_church_id_slug_key" ON "worship_functions"("church_id", "slug");

-- CreateIndex
CREATE INDEX "worship_team_members_church_id_is_active_idx" ON "worship_team_members"("church_id", "is_active");

-- CreateIndex
CREATE INDEX "worship_team_members_person_id_idx" ON "worship_team_members"("person_id");

-- CreateIndex
CREATE UNIQUE INDEX "worship_team_members_church_id_person_id_key" ON "worship_team_members"("church_id", "person_id");

-- CreateIndex
CREATE INDEX "worship_member_skills_church_id_function_id_priority_idx" ON "worship_member_skills"("church_id", "function_id", "priority");

-- CreateIndex
CREATE INDEX "worship_member_skills_team_member_id_idx" ON "worship_member_skills"("team_member_id");

-- CreateIndex
CREATE UNIQUE INDEX "worship_member_skills_team_member_id_function_id_key" ON "worship_member_skills"("team_member_id", "function_id");

-- CreateIndex
CREATE INDEX "worship_member_allowed_combinations_church_id_team_member_i_idx" ON "worship_member_allowed_combinations"("church_id", "team_member_id");

-- CreateIndex
CREATE INDEX "worship_member_allowed_combinations_function_a_id_idx" ON "worship_member_allowed_combinations"("function_a_id");

-- CreateIndex
CREATE INDEX "worship_member_allowed_combinations_function_b_id_idx" ON "worship_member_allowed_combinations"("function_b_id");

-- CreateIndex
CREATE UNIQUE INDEX "worship_member_allowed_combinations_team_member_id_function_key" ON "worship_member_allowed_combinations"("team_member_id", "function_a_id", "function_b_id");

-- AddForeignKey
ALTER TABLE "worship_functions" ADD CONSTRAINT "worship_functions_church_id_fkey" FOREIGN KEY ("church_id") REFERENCES "churches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worship_team_members" ADD CONSTRAINT "worship_team_members_church_id_fkey" FOREIGN KEY ("church_id") REFERENCES "churches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worship_team_members" ADD CONSTRAINT "worship_team_members_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "people"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worship_member_skills" ADD CONSTRAINT "worship_member_skills_church_id_fkey" FOREIGN KEY ("church_id") REFERENCES "churches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worship_member_skills" ADD CONSTRAINT "worship_member_skills_team_member_id_fkey" FOREIGN KEY ("team_member_id") REFERENCES "worship_team_members"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worship_member_skills" ADD CONSTRAINT "worship_member_skills_function_id_fkey" FOREIGN KEY ("function_id") REFERENCES "worship_functions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worship_member_allowed_combinations" ADD CONSTRAINT "worship_member_allowed_combinations_church_id_fkey" FOREIGN KEY ("church_id") REFERENCES "churches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worship_member_allowed_combinations" ADD CONSTRAINT "worship_member_allowed_combinations_team_member_id_fkey" FOREIGN KEY ("team_member_id") REFERENCES "worship_team_members"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worship_member_allowed_combinations" ADD CONSTRAINT "worship_member_allowed_combinations_function_a_id_fkey" FOREIGN KEY ("function_a_id") REFERENCES "worship_functions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worship_member_allowed_combinations" ADD CONSTRAINT "worship_member_allowed_combinations_function_b_id_fkey" FOREIGN KEY ("function_b_id") REFERENCES "worship_functions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Canonical unordered pair invariant: prevent self-combinations and duplicate reversed pairs
ALTER TABLE "public"."worship_member_allowed_combinations"
  ADD CONSTRAINT "worship_member_allowed_combinations_order_check"
  CHECK ("function_a_id" < "function_b_id");

-- Enable Row Level Security on all public tables (blocks direct PostgREST/Data API access)
ALTER TABLE "public"."worship_functions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."worship_team_members" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."worship_member_skills" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."worship_member_allowed_combinations" ENABLE ROW LEVEL SECURITY;
