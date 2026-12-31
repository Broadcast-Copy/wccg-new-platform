import { AgencyGate } from "@/components/agency/agency-gate";
import { AgencyTheme } from "@/components/agency/agency-theme";

export const metadata = { title: "Agency portal", robots: { index: false } };

export default function AgencyLayout({ children }: { children: React.ReactNode }) {
  return <AgencyTheme><AgencyGate>{children}</AgencyGate></AgencyTheme>;
}
