-- CreateEnum
CREATE TYPE "person_gender" AS ENUM ('MALE', 'FEMALE');

-- CreateTable
CREATE TABLE "people" (
    "id" UUID NOT NULL,
    "church_id" UUID NOT NULL,
    "user_id" UUID,
    "full_name" VARCHAR(120) NOT NULL,
    "display_name" VARCHAR(60),
    "gender" "person_gender",
    "email" VARCHAR(255),
    "phone" VARCHAR(30),
    "notes" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "people_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "people_church_id_is_active_full_name_idx" ON "people"("church_id", "is_active", "full_name");

-- CreateIndex
CREATE INDEX "people_user_id_idx" ON "people"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "people_church_id_user_id_key" ON "people"("church_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "people_church_id_email_key" ON "people"("church_id", "email");

-- AddForeignKey
ALTER TABLE "people" ADD CONSTRAINT "people_church_id_fkey" FOREIGN KEY ("church_id") REFERENCES "churches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "people" ADD CONSTRAINT "people_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Enable Row Level Security on all public tables (blocks direct PostgREST/Data API access)
ALTER TABLE "public"."people" ENABLE ROW LEVEL SECURITY;
