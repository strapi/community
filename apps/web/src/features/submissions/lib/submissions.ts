import { toast } from "sonner";
import {
  normalizeSubmission,
  SUBMISSION_TYPE_CONFIG,
  SUBMISSION_TYPES,
} from "./submission-types";
import type { SubmissionSummary, SubmissionsResponse } from "./types";

const CMS_URL = process.env.NEXT_PUBLIC_CMS_URL;

/** `{ packages, templates, showcases, skills }`, each row normalized. */
function normalizeResponse(
  raw: Partial<Record<string, Record<string, unknown>[]>>,
): SubmissionsResponse {
  return Object.fromEntries(
    SUBMISSION_TYPES.map((type) => {
      const { plural } = SUBMISSION_TYPE_CONFIG[type];
      return [
        plural,
        (raw[plural] ?? []).map((row) =>
          normalizeSubmission<SubmissionSummary>(type, row),
        ),
      ];
    }),
  ) as SubmissionsResponse;
}

async function extractErrorMessage(res: Response, fallback: string) {
  const body = await res.json().catch(() => null);
  return (body?.error?.message as string | undefined) || fallback;
}

/** GET /users/me/submissions — the personal "Submissions" tab's list. */
export async function getUserSubmissions(): Promise<
  SubmissionsResponse | undefined
> {
  try {
    const res = await fetch(`${CMS_URL}/api/users/me/submissions`, {
      credentials: "include",
    });

    if (!res.ok) {
      throw new Error(
        await extractErrorMessage(res, "Failed to load your submissions."),
      );
    }

    return normalizeResponse(await res.json());
  } catch (error) {
    console.error("Submissions fetch failed:", error);
    toast.error(
      error instanceof Error
        ? error.message
        : "Failed to load your submissions.",
    );
    return undefined;
  }
}

/** GET /organizations/:id/submissions — the organization "Submissions" tab's list. */
export async function getOrganizationSubmissions(
  organizationId: string,
): Promise<SubmissionsResponse | undefined> {
  try {
    const res = await fetch(
      `${CMS_URL}/api/organizations/${organizationId}/submissions`,
      { credentials: "include" },
    );

    if (!res.ok) {
      throw new Error(
        await extractErrorMessage(res, "Failed to load submissions."),
      );
    }

    return normalizeResponse(await res.json());
  } catch (error) {
    console.error("Organization submissions fetch failed:", error);
    toast.error(
      error instanceof Error ? error.message : "Failed to load submissions.",
    );
    return undefined;
  }
}
