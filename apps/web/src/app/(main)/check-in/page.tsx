import CheckInClient from "./check-in-client";
import { getCheckInLocationsFromDb } from "@/lib/content-db";

export const metadata = {
  title: "Street Team Check-In | WCCG 104.5 FM",
  description:
    "Visit WCCG events around Fayetteville and check in to earn points.",
};

export default async function CheckInPage() {
  const locations = await getCheckInLocationsFromDb();
  return <CheckInClient locations={locations} />;
}
