export interface CheckInLocation {
  id: string;
  name: string;
  description: string;
  lat: number;
  lng: number;
  points: number;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  isActive: boolean;
  address: string;
}

export const CHECK_IN_RADIUS_METERS = 200;

/** Today in Fayetteville, as YYYY-MM-DD. */
export function todayEastern(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
}

export function isOpenOn(location: CheckInLocation, day: string): boolean {
  return (
    location.isActive &&
    !!location.startDate &&
    !!location.endDate &&
    location.startDate.slice(0, 10) <= day &&
    location.endDate.slice(0, 10) >= day
  );
}
