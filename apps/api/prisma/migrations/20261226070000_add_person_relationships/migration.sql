-- CreateEnum
CREATE TYPE "person_relationship_type" AS ENUM ('PARENT', 'SIBLING', 'GRANDPARENT', 'PARENT_IN_LAW', 'OTHER_RELATIVE');

-- CreateTable
CREATE TABLE "person_relationships" (
    "id" UUID NOT NULL,
    "church_id" UUID NOT NULL,
    "source_person_id" UUID NOT NULL,
    "target_person_id" UUID NOT NULL,
    "type" "person_relationship_type" NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "person_relationships_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "person_relationships_church_id_source_person_id_target_pers_key" ON "person_relationships"("church_id", "source_person_id", "target_person_id");

-- Canonical bidirectional unique index (prevents duplicate pair regardless of direction)
CREATE UNIQUE INDEX "person_relationships_church_pair_key" ON "public"."person_relationships" ("church_id", LEAST("source_person_id", "target_person_id"), GREATEST("source_person_id", "target_person_id"));

-- CreateIndex
CREATE INDEX "person_relationships_church_id_source_person_id_idx" ON "person_relationships"("church_id", "source_person_id");

-- CreateIndex
CREATE INDEX "person_relationships_church_id_target_person_id_idx" ON "person_relationships"("church_id", "target_person_id");

-- CreateIndex
CREATE INDEX "person_relationships_source_person_id_idx" ON "person_relationships"("source_person_id");

-- CreateIndex
CREATE INDEX "person_relationships_target_person_id_idx" ON "person_relationships"("target_person_id");

-- AddForeignKey
ALTER TABLE "person_relationships" ADD CONSTRAINT "person_relationships_church_id_fkey" FOREIGN KEY ("church_id") REFERENCES "churches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "person_relationships" ADD CONSTRAINT "person_relationships_source_person_id_fkey" FOREIGN KEY ("source_person_id") REFERENCES "people"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "person_relationships" ADD CONSTRAINT "person_relationships_target_person_id_fkey" FOREIGN KEY ("target_person_id") REFERENCES "people"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Anti-self CHECK constraint
ALTER TABLE "public"."person_relationships"
  ADD CONSTRAINT "person_relationships_not_self_check"
  CHECK ("source_person_id" <> "target_person_id");

-- Enable Row Level Security (blocks direct PostgREST/Data API access)
ALTER TABLE "public"."person_relationships" ENABLE ROW LEVEL SECURITY;
