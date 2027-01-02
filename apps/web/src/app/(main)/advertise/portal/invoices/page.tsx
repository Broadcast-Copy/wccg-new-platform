"use client";

import { usePortal } from "@/components/advertiser/portal-gate";
import { ClientInvoices } from "@/components/sales/client-invoices";

export default function PortalInvoicesPage() {
  const { client } = usePortal();
  return <ClientInvoices column="client_id" id={client.id} billTo={client.name} />;
}
