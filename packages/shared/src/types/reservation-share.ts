export const MAX_RESERVATION_PILOTS = 3;

// The holder is first, followed by participants in the order they joined.
export function reservationCostShare(total: number, pilots: number, position: number): number {
  const magnitude = Math.abs(total);
  const share = Math.floor(magnitude / pilots) + (position < magnitude % pilots ? 1 : 0);
  return share === 0 ? 0 : Math.sign(total) * share;
}
