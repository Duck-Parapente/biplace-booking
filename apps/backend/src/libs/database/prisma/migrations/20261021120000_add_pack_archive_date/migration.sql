ALTER TABLE "Pack" ADD COLUMN "archivedAt" TIMESTAMPTZ(3);

-- Recover the start of the current archive period, ignoring repeated saves of
-- isArchived=true and accounting for restorations followed by another archive.
WITH archive_states AS (
    SELECT
        "aggregateId",
        "createdAt",
        "id",
        CASE
            WHEN "name" = 'PackCreatedDomainEvent'
                THEN ("payload"->'profile'->>'isArchived')::boolean
            ELSE ("payload"->'updates'->>'isArchived')::boolean
        END AS is_archived
    FROM "Event"
    WHERE ("name" = 'PackUpdatedDomainEvent'
        AND jsonb_typeof("payload"->'updates'->'isArchived') = 'boolean')
        OR ("name" = 'PackCreatedDomainEvent'
        AND jsonb_typeof("payload"->'profile'->'isArchived') = 'boolean')
), archive_transitions AS (
    SELECT *, LAG(is_archived, 1, false) OVER (
        PARTITION BY "aggregateId" ORDER BY "createdAt", "id"
    ) AS was_archived
    FROM archive_states
), latest_archivings AS (
    SELECT "aggregateId", MAX("createdAt") AS archived_at
    FROM archive_transitions
    WHERE is_archived AND NOT was_archived
    GROUP BY "aggregateId"
)
-- With no usable history, freeze the cutoff at the migration date.
UPDATE "Pack" AS pack
SET "archivedAt" = COALESCE(
    (SELECT archived_at FROM latest_archivings WHERE "aggregateId" = pack."id"),
    CURRENT_TIMESTAMP
)
WHERE pack."isArchived" = true;
