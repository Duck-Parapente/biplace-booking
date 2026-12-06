BEGIN;

CREATE TABLE "ReservationParticipant" (
    "reservationId" TEXT NOT NULL REFERENCES "Reservation"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "joinedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY ("reservationId", "userId")
);
CREATE INDEX "ReservationParticipant_userId_idx" ON "ReservationParticipant"("userId");

ALTER TABLE "FlightLog" ADD COLUMN "pilotId" TEXT REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
UPDATE "FlightLog" AS log SET "pilotId" = r."userId"
FROM "Reservation" AS r WHERE r.id = log."reservationId";

CREATE INDEX "FlightLog_reservationId_idx" ON "FlightLog"("reservationId");
DROP INDEX "FlightLog_reservationId_key";

COMMIT;
