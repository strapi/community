import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { isAuthEnabled } from "@/features/auth/lib/is-enabled";
import { PartnerApplicationForm } from "@/features/partner-application/components/partner-application-form";

export const metadata: Metadata = {
  title: "Become a Strapi partner",
};

export default function PartnerApplicationPage() {
  if (!isAuthEnabled) notFound();

  // The form reads `?org=` through `useSearchParams`.
  return (
    <Suspense>
      <PartnerApplicationForm />
    </Suspense>
  );
}
