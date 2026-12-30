-- Add PERSON_MERGED action to church_access_audit_action enum
ALTER TYPE "church_access_audit_action" ADD VALUE IF NOT EXISTS 'PERSON_MERGED';
