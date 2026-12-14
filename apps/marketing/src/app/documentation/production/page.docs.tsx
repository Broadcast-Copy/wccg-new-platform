import { GuidePage, guideMetadata } from "../guide-view";

const SLUG = "production";
export const metadata = guideMetadata(SLUG);
export default function Page() {
  return <GuidePage slug={SLUG} />;
}
