-- CreateEnum
CREATE TYPE "public"."kids_room_checkin_mode" AS ENUM ('PICKUP_CODE', 'ATTENDANCE');

-- AlterTable (additive column on kids_rooms; existing rooms preserve PICKUP_CODE)
ALTER TABLE "public"."kids_rooms"
  ADD COLUMN "checkin_mode" "public"."kids_room_checkin_mode" NOT NULL DEFAULT 'PICKUP_CODE';

-- AlterTable (additive mode column and nullable pickup code fields on kids_checkins)
ALTER TABLE "public"."kids_checkins"
  ADD COLUMN "checkin_mode" "public"."kids_room_checkin_mode" NOT NULL DEFAULT 'PICKUP_CODE',
  ALTER COLUMN "pickup_number" DROP NOT NULL,
  ALTER COLUMN "pickup_code" DROP NOT NULL;

-- AlterTable (allow NULL pickup_code on alerts triggered for ATTENDANCE check-ins)
ALTER TABLE "public"."kids_parent_alerts"
  ALTER COLUMN "pickup_code" DROP NOT NULL;

-- Replace CHECK constraint to allow NULL pickup_number for ATTENDANCE mode
ALTER TABLE "public"."kids_checkins"
  DROP CONSTRAINT "kids_checkins_pickup_number_check";

ALTER TABLE "public"."kids_checkins"
  ADD CONSTRAINT "kids_checkins_pickup_number_check"
  CHECK ("pickup_number" IS NULL OR "pickup_number" >= 1);

-- Ensure pickup_number and pickup_code are always both NULL or both NOT NULL
ALTER TABLE "public"."kids_checkins"
  ADD CONSTRAINT "kids_checkins_pickup_code_consistency_check"
  CHECK (
    ("pickup_number" IS NULL AND "pickup_code" IS NULL)
    OR ("pickup_number" IS NOT NULL AND "pickup_code" IS NOT NULL)
  );

-- Ensure PICKUP_CODE check-ins always have a pickup number and code
ALTER TABLE "public"."kids_checkins"
  ADD CONSTRAINT "kids_checkins_mode_code_check"
  CHECK (
    "checkin_mode" <> 'PICKUP_CODE'
    OR ("pickup_number" IS NOT NULL AND "pickup_code" IS NOT NULL)
  );
