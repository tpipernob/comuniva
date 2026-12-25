-- CreateEnum
CREATE TYPE "person_membership_status" AS ENUM ('VISITOR', 'ATTENDEE', 'MEMBER');

-- CreateEnum
CREATE TYPE "person_marital_status" AS ENUM ('SINGLE', 'MARRIED', 'WIDOWED', 'DIVORCED');

-- CreateEnum
CREATE TYPE "family_member_role" AS ENUM ('SPOUSE', 'RESPONSIBLE', 'CHILD', 'OTHER');

-- AlterTable
ALTER TABLE "people"
  ADD COLUMN "birth_month" SMALLINT,
  ADD COLUMN "membership_status" "person_membership_status" NOT NULL DEFAULT 'ATTENDEE',
  ADD COLUMN "marital_status" "person_marital_status",
  ADD COLUMN "is_baptized" BOOLEAN,
  ADD COLUMN "baptism_date" DATE,
  ADD COLUMN "joined_church_at" DATE,
  ADD COLUMN "address_zip_code" VARCHAR(12),
  ADD COLUMN "address_street" VARCHAR(150),
  ADD COLUMN "address_number" VARCHAR(20),
  ADD COLUMN "address_complement" VARCHAR(80),
  ADD COLUMN "address_neighborhood" VARCHAR(80),
  ADD COLUMN "address_city" VARCHAR(80),
  ADD COLUMN "address_state" CHAR(2),
  ADD COLUMN "emergency_contact_name" VARCHAR(120),
  ADD COLUMN "emergency_contact_phone" VARCHAR(30);

-- Backfill existing records conservatively (CHURCH -> ATTENDEE, VISITOR -> VISITOR) and birth_month
UPDATE "public"."people"
SET
  "membership_status" = CASE
    WHEN "affiliation" = 'VISITOR' THEN 'VISITOR'::"person_membership_status"
    ELSE 'ATTENDEE'::"person_membership_status"
  END,
  "birth_month" = CASE
    WHEN "birth_date" IS NOT NULL THEN EXTRACT(MONTH FROM "birth_date")::smallint
    ELSE NULL
  END;

-- CreateTable
CREATE TABLE "families" (
    "id" UUID NOT NULL,
    "church_id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "notes" VARCHAR(500),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "families_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "family_members" (
    "id" UUID NOT NULL,
    "church_id" UUID NOT NULL,
    "family_id" UUID NOT NULL,
    "person_id" UUID NOT NULL,
    "role" "family_member_role" NOT NULL DEFAULT 'OTHER',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "family_members_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "people_church_id_membership_status_is_active_full_name_idx" ON "people"("church_id", "membership_status", "is_active", "full_name");

-- CreateIndex
CREATE INDEX "people_church_id_is_active_birth_month_idx" ON "people"("church_id", "is_active", "birth_month");

-- CreateIndex
CREATE INDEX "families_church_id_name_idx" ON "families"("church_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "family_members_person_id_key" ON "family_members"("person_id");

-- CreateIndex
CREATE UNIQUE INDEX "family_members_church_id_person_id_key" ON "family_members"("church_id", "person_id");

-- CreateIndex
CREATE UNIQUE INDEX "family_members_family_id_person_id_key" ON "family_members"("family_id", "person_id");

-- CreateIndex
CREATE INDEX "family_members_church_id_family_id_idx" ON "family_members"("church_id", "family_id");

-- CreateIndex
CREATE INDEX "family_members_family_id_idx" ON "family_members"("family_id");

-- AddForeignKey
ALTER TABLE "families" ADD CONSTRAINT "families_church_id_fkey" FOREIGN KEY ("church_id") REFERENCES "churches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "family_members" ADD CONSTRAINT "family_members_church_id_fkey" FOREIGN KEY ("church_id") REFERENCES "churches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "family_members" ADD CONSTRAINT "family_members_family_id_fkey" FOREIGN KEY ("family_id") REFERENCES "families"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "family_members" ADD CONSTRAINT "family_members_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "people"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Structural integrity CHECK constraints (no non-immutable CURRENT_DATE)
ALTER TABLE "public"."people"
  ADD CONSTRAINT "people_affiliation_membership_status_check"
  CHECK (
    ("affiliation" = 'VISITOR' AND "membership_status" = 'VISITOR')
    OR ("affiliation" = 'CHURCH' AND "membership_status" IN ('ATTENDEE', 'MEMBER'))
  );

ALTER TABLE "public"."people"
  ADD CONSTRAINT "people_birth_month_consistency_check"
  CHECK (
    ("birth_date" IS NULL AND "birth_month" IS NULL)
    OR ("birth_date" IS NOT NULL AND "birth_month" BETWEEN 1 AND 12)
  );

ALTER TABLE "public"."people"
  ADD CONSTRAINT "people_baptism_consistency_check"
  CHECK ("is_baptized" IS NOT FALSE OR "baptism_date" IS NULL);

ALTER TABLE "public"."people"
  ADD CONSTRAINT "people_baptism_date_min_check"
  CHECK ("baptism_date" IS NULL OR "baptism_date" >= DATE '1900-01-01');

ALTER TABLE "public"."people"
  ADD CONSTRAINT "people_joined_church_at_min_check"
  CHECK ("joined_church_at" IS NULL OR "joined_church_at" >= DATE '1900-01-01');

ALTER TABLE "public"."people"
  ADD CONSTRAINT "people_address_state_len_check"
  CHECK ("address_state" IS NULL OR char_length("address_state") = 2);

-- Enable Row Level Security on new tables (blocks direct PostgREST/Data API access)
ALTER TABLE "public"."families" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."family_members" ENABLE ROW LEVEL SECURITY;
