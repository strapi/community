"use client";

import { useEffect, useState } from "react";
import { authClient } from "@/features/auth/lib/client";

const CMS_URL = process.env.NEXT_PUBLIC_CMS_URL;

export type ApplicantOrganization = {
  id: number;
  name: string;
  slug: string;
  website: string | null;
  status: "none" | "pending" | "approved" | "declined" | "partner";
};

type PartnerApplications = {
  /** False until the CMS has the HubSpot form configured. */
  enabled: boolean;
  /** Only organizations the user is an owner/admin of. */
  organizations: ApplicantOrganization[];
};

const NONE: PartnerApplications = { enabled: false, organizations: [] };

async function getPartnerApplications(): Promise<PartnerApplications> {
  try {
    const res = await fetch(
      `${CMS_URL}/api/organizations/partner-applications`,
      { credentials: "include" },
    );
    if (!res.ok) return NONE;
    return (await res.json()) as PartnerApplications;
  } catch {
    return NONE;
  }
}

/** Where the signed-in user's organizations stand in the partner program. */
export function usePartnerApplications() {
  const { data: session, isPending: sessionPending } = authClient.useSession();
  const userId = session?.user?.id;

  const [state, setState] = useState<PartnerApplications & { userId?: string }>(
    NONE,
  );

  useEffect(() => {
    if (!userId) return;

    let cancelled = false;
    getPartnerApplications().then((applications) => {
      if (!cancelled) setState({ ...applications, userId });
    });

    return () => {
      cancelled = true;
    };
  }, [userId]);

  const isCurrent = !!userId && state.userId === userId;

  return {
    ...(isCurrent ? state : NONE),
    isPending: sessionPending || (!!userId && !isCurrent),
  };
}

/** Resolves to an error message, or `null` when the application was sent. */
export async function submitPartnerApplication(
  organizationId: number,
  answers: Record<string, unknown>,
): Promise<string | null> {
  try {
    const res = await fetch(
      `${CMS_URL}/api/organizations/${organizationId}/partner-application`,
      {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(answers),
      },
    );
    if (res.ok) return null;
    const body = await res.json().catch(() => null);
    return (
      (body?.error?.message as string | undefined) ||
      "Could not send your application. Please try again."
    );
  } catch {
    return "Could not reach the server. Please try again later.";
  }
}
