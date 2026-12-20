-- CreateEnum
CREATE TYPE "public"."holyrics_target_status" AS ENUM ('UNKNOWN', 'CONNECTED', 'UNREACHABLE');

-- CreateEnum
CREATE TYPE "public"."holyrics_test_alert_status" AS ENUM ('PENDING', 'DISPLAYED', 'EXPIRED');

-- CreateTable
CREATE TABLE "public"."holyrics_bridges" (
    "id" UUID NOT NULL,
    "church_id" UUID NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "token_prefix" VARCHAR(20) NOT NULL,
    "token_hash" VARCHAR(64) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "last_seen_at" TIMESTAMPTZ(6),
    "last_holyrics_status" "public"."holyrics_target_status" NOT NULL DEFAULT 'UNKNOWN',
    "last_error_message" VARCHAR(240),
    "agent_version" VARCHAR(32),
    "created_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "holyrics_bridges_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."holyrics_bridge_test_alerts" (
    "id" UUID NOT NULL,
    "church_id" UUID NOT NULL,
    "bridge_id" UUID NOT NULL,
    "display_message" VARCHAR(240) NOT NULL,
    "duration_seconds" INTEGER NOT NULL DEFAULT 15,
    "status" "public"."holyrics_test_alert_status" NOT NULL DEFAULT 'PENDING',
    "requested_by_user_id" UUID,
    "displayed_at" TIMESTAMPTZ(6),
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "holyrics_bridge_test_alerts_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "holyrics_bridge_test_alerts_duration_check" CHECK ("duration_seconds" BETWEEN 5 AND 120),
    CONSTRAINT "holyrics_bridge_test_alerts_expiry_check" CHECK ("expires_at" > "created_at")
);

-- CreateIndex
CREATE UNIQUE INDEX "holyrics_bridges_token_hash_key" ON "public"."holyrics_bridges"("token_hash");

-- CreateIndex
CREATE INDEX "holyrics_bridges_church_id_is_active_name_idx" ON "public"."holyrics_bridges"("church_id", "is_active", "name");

-- CreateIndex
CREATE INDEX "holyrics_bridges_created_by_user_id_idx" ON "public"."holyrics_bridges"("created_by_user_id");

-- CreateIndex
CREATE INDEX "holyrics_bridge_test_alerts_church_id_bridge_id_status_expi_idx" ON "public"."holyrics_bridge_test_alerts"("church_id", "bridge_id", "status", "expires_at");

-- CreateIndex
CREATE INDEX "holyrics_bridge_test_alerts_bridge_id_idx" ON "public"."holyrics_bridge_test_alerts"("bridge_id");

-- CreateIndex
CREATE INDEX "holyrics_bridge_test_alerts_requested_by_user_id_idx" ON "public"."holyrics_bridge_test_alerts"("requested_by_user_id");

-- AddForeignKey
ALTER TABLE "public"."holyrics_bridges" ADD CONSTRAINT "holyrics_bridges_church_id_fkey" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."holyrics_bridges" ADD CONSTRAINT "holyrics_bridges_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."holyrics_bridge_test_alerts" ADD CONSTRAINT "holyrics_bridge_test_alerts_church_id_fkey" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."holyrics_bridge_test_alerts" ADD CONSTRAINT "holyrics_bridge_test_alerts_bridge_id_fkey" FOREIGN KEY ("bridge_id") REFERENCES "public"."holyrics_bridges"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."holyrics_bridge_test_alerts" ADD CONSTRAINT "holyrics_bridge_test_alerts_requested_by_user_id_fkey" FOREIGN KEY ("requested_by_user_id") REFERENCES "public"."users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Enable Row Level Security (no permissive policies for anon/authenticated)
ALTER TABLE "public"."holyrics_bridges" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."holyrics_bridge_test_alerts" ENABLE ROW LEVEL SECURITY;
