CREATE INDEX "Reservation_userId_startingDate_idx" ON "Reservation"("userId", "startingDate");

ALTER TABLE "User" DROP COLUMN "currentScore";
