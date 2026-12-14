import { GuidePage, guideMetadata } from "../guide-view";

const SLUG = "daily-log";
export const metadata = guideMetadata(SLUG);
export default function Page() {
  return <GuidePage slug={SLUG} />;
}
