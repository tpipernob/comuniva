-- Migrate existing LEADER global roles to MEMBER before tightening the enum
UPDATE "church_memberships" SET "role" = 'MEMBER' WHERE "role" = 'LEADER';
UPDATE "church_access_audit_logs" SET "previous_role" = 'MEMBER' WHERE "previous_role" = 'LEADER';
UPDATE "church_access_audit_logs" SET "new_role" = 'MEMBER' WHERE "new_role" = 'LEADER';

-- Recreate church_role enum without LEADER
CREATE TYPE "church_role_new" AS ENUM ('ADMIN', 'MEMBER');
ALTER TABLE "church_memberships" ALTER COLUMN "role" DROP DEFAULT;
ALTER TABLE "church_memberships"
  ALTER COLUMN "role" TYPE "church_role_new" USING ("role"::text::"church_role_new");
ALTER TABLE "church_access_audit_logs"
  ALTER COLUMN "previous_role" TYPE "church_role_new" USING ("previous_role"::text::"church_role_new");
ALTER TABLE "church_access_audit_logs"
  ALTER COLUMN "new_role" TYPE "church_role_new" USING ("new_role"::text::"church_role_new");
ALTER TYPE "church_role" RENAME TO "church_role_old";
ALTER TYPE "church_role_new" RENAME TO "church_role";
DROP TYPE "church_role_old";
ALTER TABLE "church_memberships" ALTER COLUMN "role" SET DEFAULT 'MEMBER';

-- Extend church_access_audit_action with ministry events
ALTER TYPE "church_access_audit_action" ADD VALUE IF NOT EXISTS 'MINISTRY_ASSIGNED';
ALTER TYPE "church_access_audit_action" ADD VALUE IF NOT EXISTS 'MINISTRY_ROLE_CHANGED';
ALTER TYPE "church_access_audit_action" ADD VALUE IF NOT EXISTS 'MINISTRY_REMOVED';

-- Alter church_access_audit_logs to support ministry auditing and people without email
ALTER TABLE "church_access_audit_logs"
  ALTER COLUMN "target_email" DROP NOT NULL,
  ADD COLUMN "target_person_id" UUID,
  ADD COLUMN "ministry" VARCHAR(24),
  ADD COLUMN "previous_ministry_role" VARCHAR(32),
  ADD COLUMN "new_ministry_role" VARCHAR(32);

CREATE INDEX "church_access_audit_logs_target_person_id_idx"
  ON "church_access_audit_logs"("target_person_id");

ALTER TABLE "church_access_audit_logs"
  ADD CONSTRAINT "church_access_audit_logs_target_person_id_fkey"
  FOREIGN KEY ("target_person_id") REFERENCES "people"("id") ON DELETE SET NULL ON UPDATE CASCADE;
