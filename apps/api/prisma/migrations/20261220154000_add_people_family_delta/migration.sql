-- CreateEnum
CREATE TYPE "person_affiliation" AS ENUM ('CHURCH', 'VISITOR');

-- CreateEnum
CREATE TYPE "guardian_relationship" AS ENUM ('PARENT', 'GRANDPARENT', 'RELATIVE', 'AUTHORIZED', 'OTHER');

-- AlterTable
ALTER TABLE "people"
  ADD COLUMN "birth_date" DATE,
  ADD COLUMN "affiliation" "person_affiliation" NOT NULL DEFAULT 'CHURCH';

-- CreateTable
CREATE TABLE "person_guardians" (
    "id" UUID NOT NULL,
    "church_id" UUID NOT NULL,
    "dependent_person_id" UUID NOT NULL,
    "guardian_person_id" UUID NOT NULL,
    "relationship" "guardian_relationship" NOT NULL DEFAULT 'PARENT',
    "is_primary" BOOLEAN NOT NULL DEFAULT false,
    "can_pickup" BOOLEAN NOT NULL DEFAULT true,
    "notes" VARCHAR(240),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "person_guardians_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "people_church_id_affiliation_is_active_full_name_idx" ON "people"("church_id", "affiliation", "is_active", "full_name");

-- CreateIndex
CREATE INDEX "people_church_id_birth_date_idx" ON "people"("church_id", "birth_date");

-- CreateIndex
CREATE INDEX "person_guardians_church_id_dependent_person_id_idx" ON "person_guardians"("church_id", "dependent_person_id");

-- CreateIndex
CREATE INDEX "person_guardians_church_id_guardian_person_id_idx" ON "person_guardians"("church_id", "guardian_person_id");

-- CreateIndex
CREATE INDEX "person_guardians_dependent_person_id_idx" ON "person_guardians"("dependent_person_id");

-- CreateIndex
CREATE INDEX "person_guardians_guardian_person_id_idx" ON "person_guardians"("guardian_person_id");

-- CreateIndex
CREATE UNIQUE INDEX "person_guardians_dependent_person_id_guardian_person_id_key" ON "person_guardians"("dependent_person_id", "guardian_person_id");

-- AddForeignKey
ALTER TABLE "person_guardians" ADD CONSTRAINT "person_guardians_church_id_fkey" FOREIGN KEY ("church_id") REFERENCES "churches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "person_guardians" ADD CONSTRAINT "person_guardians_dependent_person_id_fkey" FOREIGN KEY ("dependent_person_id") REFERENCES "people"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "person_guardians" ADD CONSTRAINT "person_guardians_guardian_person_id_fkey" FOREIGN KEY ("guardian_person_id") REFERENCES "people"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Structural integrity CHECK constraints (no non-immutable CURRENT_DATE)
ALTER TABLE "public"."people"
  ADD CONSTRAINT "people_birth_date_min_check"
  CHECK ("birth_date" IS NULL OR "birth_date" >= DATE '1900-01-01');

ALTER TABLE "public"."person_guardians"
  ADD CONSTRAINT "person_guardians_not_self_check"
  CHECK ("dependent_person_id" <> "guardian_person_id");

-- Enable Row Level Security on person_guardians (blocks direct PostgREST/Data API access)
ALTER TABLE "public"."person_guardians" ENABLE ROW LEVEL SECURITY;
