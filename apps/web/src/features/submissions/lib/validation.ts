import { SUBMISSION_TYPE_CONFIG } from "./submission-types";
import type { SubmissionType } from "./types";

/**
 * Inline validation for the edit form's plain-text fields, mirroring the
 * touched/submitAttempted pattern in
 * `apps/web/src/features/auth/components/profile-view/validation.ts`. Kept
 * intentionally light — whether `description`/`link` are required comes
 * from `SUBMISSION_TYPE_CONFIG`. The real
 * backstops either way: the server-side field whitelist/read-only guard
 * (`apps/cms/src/api/<type>/controllers/*.ts`) and, for
 * `DESCRIPTION_MAX_LENGTH`, the `maxLength` on each content type's
 * `description` schema attribute.
 */

export const NAME_MAX_LENGTH = 50;
export const DESCRIPTION_MAX_LENGTH = 300;

export type SubmissionFormValues = {
  name: string;
  description: string;
  /**
   * The type's external link (template demo / showcase live site) —
   * validated as a URL when present, required only where the type says so.
   */
  link: string;
};

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

export function validateSubmissionField(
  type: SubmissionType,
  name: keyof SubmissionFormValues,
  value: string,
): string | undefined {
  const trimmed = value.trim();

  if (name === "name") {
    if (!trimmed) return "Name is required.";
    if (trimmed.length > NAME_MAX_LENGTH) {
      return `Name must be ${NAME_MAX_LENGTH} characters or fewer.`;
    }
  }

  if (name === "description") {
    if (SUBMISSION_TYPE_CONFIG[type].descriptionRequired && !trimmed) {
      return "Description is required.";
    }
    if (trimmed.length > DESCRIPTION_MAX_LENGTH) {
      return `Description must be ${DESCRIPTION_MAX_LENGTH} characters or fewer.`;
    }
  }

  if (name === "link") {
    const link = SUBMISSION_TYPE_CONFIG[type].link;
    if (!link) return undefined;
    if (link.required && !trimmed) return `${link.label} is required.`;
    if (trimmed && !isHttpUrl(trimmed)) {
      return "Enter a valid URL, e.g. https://example.com.";
    }
  }

  return undefined;
}

export function validateSubmissionForm(
  type: SubmissionType,
  values: SubmissionFormValues,
): Partial<Record<keyof SubmissionFormValues, string>> {
  const errors: Partial<Record<keyof SubmissionFormValues, string>> = {};

  for (const field of ["name", "description", "link"] as const) {
    const error = validateSubmissionField(type, field, values[field]);
    if (error) errors[field] = error;
  }

  return errors;
}
