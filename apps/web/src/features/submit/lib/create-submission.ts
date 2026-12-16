const CMS_URL = process.env.NEXT_PUBLIC_CMS_URL;

export type SubmissionKind = "packages" | "templates" | "showcases" | "skills";

/**
 * POST /api/moderation/:plural/submit — called directly from the browser
 * (not through a Next.js route) with the caller's better-auth session
 * cookie, same pattern as `updateSubmission`/`transferSubmission` in
 * `features/submissions/lib/submission-edit.ts`. `payload` carries
 * `owner_type`/`owner_id` (see the submit forms' "Submit as" selector) —
 * the CMS still derives the *submitter* from the session, but validates
 * that the chosen owner (if an organization) is one they administer.
 *
 * Sent as multipart (`data` as JSON plus the optional `image` file) so the
 * CMS uploads the logo/screenshot itself, behind the same session check.
 */
export async function createSubmission(
  kind: SubmissionKind,
  payload: Record<string, unknown>,
  image: File | null,
): Promise<{ documentId: string } | { error: string }> {
  try {
    const form = new FormData();
    form.append("data", JSON.stringify(payload));
    if (image) form.append("image", image, image.name);

    const res = await fetch(`${CMS_URL}/api/moderation/${kind}/submit`, {
      method: "POST",
      credentials: "include",
      body: form,
    });

    if (!res.ok) {
      const body = await res.json().catch(() => null);
      return {
        error:
          (body?.error?.message as string | undefined) ||
          "Submission failed. Please try again.",
      };
    }

    const body = (await res.json()) as { data: { documentId: string } };
    return { documentId: body.data.documentId };
  } catch {
    return { error: "Could not reach the server. Please try again later." };
  }
}
