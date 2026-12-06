import type { CloseReservationDto } from 'shared';

export const useReservation = () => {
  const { callApi } = useApi();
  const { getReservationWishes } = useReservationWish();

  const cancelReservation = async (reservationId: string): Promise<void> => {
    await callApi(`/reservations/${reservationId}`, { method: 'DELETE' });
    await getReservationWishes();
  };

  const closeReservation = async (
    reservationId: string,
    closeData: CloseReservationDto,
  ): Promise<void> => {
    await callApi(`/reservations/${reservationId}/close`, {
      method: 'POST',
      body: JSON.stringify(closeData),
    });
  };

  const updateReservation = async (reservationId: string, manualCost: number): Promise<void> => {
    await callApi(`/reservations/${reservationId}`, {
      method: 'PATCH',
      body: JSON.stringify({ manualCost }),
    });
  };

  return {
    cancelReservation,
    closeReservation,
    updateReservation,
  };
};
