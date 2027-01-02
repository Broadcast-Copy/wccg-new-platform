"use client";

import { useAgency } from "@/components/agency/agency-gate";
import { ClientInvoices } from "@/components/sales/client-invoices";

export default function AgencyInvoicesPage() {
  const { agency } = useAgency();
  return <ClientInvoices key={agency.id} column="agency_id" id={agency.id} billTo={agency.name} />;
}
