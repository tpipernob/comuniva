-- CreateEnum
CREATE TYPE "family_invitation_kind" AS ENUM ('FAMILY_MEMBER', 'EXTERNAL_GUARDIAN');

-- CreateEnum
CREATE TYPE "family_invitation_status" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED', 'CANCELLED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "dependent_link_request_status" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');

-- CreateTable
CREATE TABLE "family_invitations" (
    "id" UUID NOT NULL,
    "church_id" UUID NOT NULL,
    "kind" "family_invitation_kind" NOT NULL,
    "family_id" UUID,
    "dependent_person_id" UUID,
    "inviter_person_id" UUID NOT NULL,
    "invitee_person_id" UUID,
    "family_role" "family_member_role",
    "guardian_relationship" "guardian_relationship",
    "can_pickup" BOOLEAN NOT NULL DEFAULT true,
    "code" VARCHAR(16),
    "status" "family_invitation_status" NOT NULL DEFAULT 'PENDING',
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "accepted_by_person_id" UUID,
    "responded_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "family_invitations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dependent_link_requests" (
    "id" UUID NOT NULL,
    "church_id" UUID NOT NULL,
    "dependent_person_id" UUID NOT NULL,
    "requester_person_id" UUID NOT NULL,
    "requested_child_name" VARCHAR(120) NOT NULL,
    "relationship" "guardian_relationship" NOT NULL DEFAULT 'PARENT',
    "status" "dependent_link_request_status" NOT NULL DEFAULT 'PENDING',
    "resolved_by_person_id" UUID,
    "resolved_by_user_id" UUID,
    "resolved_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "dependent_link_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "family_invitations_code_key" ON "family_invitations"("code");

-- CreateIndex
CREATE INDEX "family_invitations_church_id_status_expires_at_idx" ON "family_invitations"("church_id", "status", "expires_at");
CREATE INDEX "family_invitations_church_id_inviter_person_id_idx" ON "family_invitations"("church_id", "inviter_person_id");
CREATE INDEX "family_invitations_church_id_invitee_person_id_status_idx" ON "family_invitations"("church_id", "invitee_person_id", "status");
CREATE INDEX "family_invitations_family_id_idx" ON "family_invitations"("family_id");
CREATE INDEX "family_invitations_dependent_person_id_idx" ON "family_invitations"("dependent_person_id");
CREATE INDEX "family_invitations_inviter_person_id_idx" ON "family_invitations"("inviter_person_id");
CREATE INDEX "family_invitations_invitee_person_id_idx" ON "family_invitations"("invitee_person_id");
CREATE INDEX "family_invitations_accepted_by_person_id_idx" ON "family_invitations"("accepted_by_person_id");

-- CreateIndex
CREATE INDEX "dependent_link_requests_church_id_status_created_at_idx" ON "dependent_link_requests"("church_id", "status", "created_at");
CREATE INDEX "dependent_link_requests_church_id_dependent_person_id_statu_idx" ON "dependent_link_requests"("church_id", "dependent_person_id", "status");
CREATE INDEX "dependent_link_requests_church_id_requester_person_id_statu_idx" ON "dependent_link_requests"("church_id", "requester_person_id", "status");
CREATE INDEX "dependent_link_requests_dependent_person_id_idx" ON "dependent_link_requests"("dependent_person_id");
CREATE INDEX "dependent_link_requests_requester_person_id_idx" ON "dependent_link_requests"("requester_person_id");
CREATE INDEX "dependent_link_requests_resolved_by_person_id_idx" ON "dependent_link_requests"("resolved_by_person_id");
CREATE INDEX "dependent_link_requests_resolved_by_user_id_idx" ON "dependent_link_requests"("resolved_by_user_id");

-- Partial unique indexes (avoid duplicate pending in-app invitations & link requests)
CREATE UNIQUE INDEX "family_invitations_pending_family_invitee_key"
  ON "public"."family_invitations" ("church_id", "family_id", "invitee_person_id")
  WHERE "status" = 'PENDING' AND "kind" = 'FAMILY_MEMBER' AND "invitee_person_id" IS NOT NULL;

CREATE UNIQUE INDEX "family_invitations_pending_guardian_invitee_key"
  ON "public"."family_invitations" ("church_id", "dependent_person_id", "invitee_person_id")
  WHERE "status" = 'PENDING' AND "kind" = 'EXTERNAL_GUARDIAN' AND "invitee_person_id" IS NOT NULL;

CREATE UNIQUE INDEX "dependent_link_requests_pending_pair_key"
  ON "public"."dependent_link_requests" ("church_id", "dependent_person_id", "requester_person_id")
  WHERE "status" = 'PENDING';

-- AddForeignKey
ALTER TABLE "family_invitations" ADD CONSTRAINT "family_invitations_church_id_fkey" FOREIGN KEY ("church_id") REFERENCES "churches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "family_invitations" ADD CONSTRAINT "family_invitations_family_id_fkey" FOREIGN KEY ("family_id") REFERENCES "families"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "family_invitations" ADD CONSTRAINT "family_invitations_dependent_person_id_fkey" FOREIGN KEY ("dependent_person_id") REFERENCES "people"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "family_invitations" ADD CONSTRAINT "family_invitations_inviter_person_id_fkey" FOREIGN KEY ("inviter_person_id") REFERENCES "people"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "family_invitations" ADD CONSTRAINT "family_invitations_invitee_person_id_fkey" FOREIGN KEY ("invitee_person_id") REFERENCES "people"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "family_invitations" ADD CONSTRAINT "family_invitations_accepted_by_person_id_fkey" FOREIGN KEY ("accepted_by_person_id") REFERENCES "people"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "dependent_link_requests" ADD CONSTRAINT "dependent_link_requests_church_id_fkey" FOREIGN KEY ("church_id") REFERENCES "churches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "dependent_link_requests" ADD CONSTRAINT "dependent_link_requests_dependent_person_id_fkey" FOREIGN KEY ("dependent_person_id") REFERENCES "people"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "dependent_link_requests" ADD CONSTRAINT "dependent_link_requests_requester_person_id_fkey" FOREIGN KEY ("requester_person_id") REFERENCES "people"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "dependent_link_requests" ADD CONSTRAINT "dependent_link_requests_resolved_by_person_id_fkey" FOREIGN KEY ("resolved_by_person_id") REFERENCES "people"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "dependent_link_requests" ADD CONSTRAINT "dependent_link_requests_resolved_by_user_id_fkey" FOREIGN KEY ("resolved_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Immutable CHECK constraints
ALTER TABLE "public"."family_invitations"
  ADD CONSTRAINT "family_invitations_kind_fields_check"
  CHECK (
    (
      "kind" = 'FAMILY_MEMBER'
      AND "family_id" IS NOT NULL
      AND "family_role" IS NOT NULL
      AND "dependent_person_id" IS NULL
    )
    OR (
      "kind" = 'EXTERNAL_GUARDIAN'
      AND "dependent_person_id" IS NOT NULL
      AND "guardian_relationship" IS NOT NULL
    )
  );

ALTER TABLE "public"."family_invitations"
  ADD CONSTRAINT "family_invitations_not_self_check"
  CHECK ("invitee_person_id" IS NULL OR "invitee_person_id" <> "inviter_person_id");

ALTER TABLE "public"."family_invitations"
  ADD CONSTRAINT "family_invitations_channel_check"
  CHECK (
    ("invitee_person_id" IS NOT NULL AND "code" IS NULL)
    OR ("invitee_person_id" IS NULL AND "code" IS NOT NULL)
  );

ALTER TABLE "public"."dependent_link_requests"
  ADD CONSTRAINT "dependent_link_requests_not_self_check"
  CHECK ("dependent_person_id" <> "requester_person_id");

-- Enable Row Level Security (blocks direct PostgREST/Data API access)
ALTER TABLE "public"."family_invitations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."dependent_link_requests" ENABLE ROW LEVEL SECURITY;
