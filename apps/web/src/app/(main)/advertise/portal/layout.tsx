import { PortalGate } from "@/components/advertiser/portal-gate";

export default function AdvertiserPortalLayout({ children }: { children: React.ReactNode }) {
  return <PortalGate>{children}</PortalGate>;
}
