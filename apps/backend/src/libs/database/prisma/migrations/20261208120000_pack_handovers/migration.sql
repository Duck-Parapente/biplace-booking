BEGIN;

CREATE TABLE "PackHandoverNotice" (
    "reservationId" TEXT NOT NULL REFERENCES "Reservation"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "recipientId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "contactId" TEXT NOT NULL,
    PRIMARY KEY ("reservationId", "recipientId")
);

CREATE INDEX "Reservation_packId_startingDate_idx" ON "Reservation"("packId", "startingDate");

COMMIT;
