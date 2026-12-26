-- CreateEnum
CREATE TYPE "church_access_audit_action" AS ENUM (
  'PRE_REGISTERED',
  'ROLE_CHANGED',
  'DEACTIVATED',
  'REACTIVATED',
  'PRE_REGISTRATION_CANCELLED'
);

-- CreateTable
CREATE TABLE "church_access_audit_logs" (
    "id" UUID NOT NULL,
    "church_id" UUID NOT NULL,
    "actor_user_id" UUID,
    "actor_name" VARCHAR(120) NOT NULL,
    "actor_email" VARCHAR(255) NOT NULL,
    "target_user_id" UUID,
    "target_name" VARCHAR(120) NOT NULL,
    "target_email" VARCHAR(255) NOT NULL,
    "action" "church_access_audit_action" NOT NULL,
    "previous_role" "church_role",
    "new_role" "church_role",
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "church_access_audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "church_access_audit_logs_church_id_created_at_idx"
  ON "church_access_audit_logs"("church_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "church_access_audit_logs_church_id_target_user_id_created_at_idx"
  ON "church_access_audit_logs"("church_id", "target_user_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "church_access_audit_logs_actor_user_id_idx"
  ON "church_access_audit_logs"("actor_user_id");

-- CreateIndex
CREATE INDEX "church_access_audit_logs_target_user_id_idx"
  ON "church_access_audit_logs"("target_user_id");

-- AddForeignKey
ALTER TABLE "church_access_audit_logs"
  ADD CONSTRAINT "church_access_audit_logs_church_id_fkey"
  FOREIGN KEY ("church_id") REFERENCES "churches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "church_access_audit_logs"
  ADD CONSTRAINT "church_access_audit_logs_actor_user_id_fkey"
  FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "church_access_audit_logs"
  ADD CONSTRAINT "church_access_audit_logs_target_user_id_fkey"
  FOREIGN KEY ("target_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Enable Row Level Security (blocks direct PostgREST/Data API access)
ALTER TABLE "public"."church_access_audit_logs" ENABLE ROW LEVEL SECURITY;
