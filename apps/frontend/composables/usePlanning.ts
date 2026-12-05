import type { PlanningDayDto } from 'shared';

import { getMonday, getWeekDays } from './useDateHelpers';

export interface PlanningWeek {
  key: string;
  start: Date;
  days: PlanningDayDto[];
}

export function planningDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function shiftPlanningWeek(date: Date, weeks: number): Date {
  const start = new Date(date);
  start.setDate(start.getDate() + weeks * 7);
  return start;
}

export const usePlanning = () => {
  const { callApi } = useApi();

  async function fetchWeeks(
    first: Date,
    last = getWeekDays(getMonday(first)).sunday,
  ): Promise<PlanningWeek[]> {
    const startDate = planningDateKey(first);
    const endDate = planningDateKey(last);
    const days = await callApi<PlanningDayDto[]>(
      `/planning?startDate=${startDate}&endDate=${endDate}`,
    );
    const daysByDate = new Map(
      days.map((day) => [
        day.date.slice(0, 10),
        {
          ...day,
          packs: [...day.packs].sort((a, b) => a.packLabel.localeCompare(b.packLabel)),
        },
      ]),
    );

    const weeks: PlanningWeek[] = [];
    for (
      let start = getMonday(first);
      planningDateKey(start) <= endDate;
      start = shiftPlanningWeek(start, 1)
    ) {
      const week: PlanningWeek = { key: planningDateKey(start), start, days: [] };
      for (let offset = 0; offset < 7; offset++) {
        const date = new Date(start);
        date.setDate(start.getDate() + offset);
        const day = daysByDate.get(planningDateKey(date));
        if (day) week.days.push(day);
      }
      weeks.push(week);
    }

    return weeks;
  }

  return { fetchWeeks };
};
