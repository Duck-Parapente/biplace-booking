ALTER TABLE "User" ADD COLUMN "packManagerRoleSyncPending" BOOLEAN NOT NULL DEFAULT false;

-- Record the actual owners in the same transaction as the pack write. A failed
-- Auth0 request leaves the flag set so the backend can retry after a restart.
CREATE FUNCTION mark_pack_managers_for_role_sync() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        UPDATE "User" SET "packManagerRoleSyncPending" = true WHERE id = NEW."ownerId";
    ELSIF OLD."ownerId" IS DISTINCT FROM NEW."ownerId" THEN
        UPDATE "User" SET "packManagerRoleSyncPending" = true
        WHERE id IN (OLD."ownerId", NEW."ownerId");
    END IF;
    RETURN NULL;
END;
$$;

CREATE TRIGGER pack_manager_role_sync
AFTER INSERT OR UPDATE OF "ownerId" ON "Pack"
FOR EACH ROW EXECUTE FUNCTION mark_pack_managers_for_role_sync();
