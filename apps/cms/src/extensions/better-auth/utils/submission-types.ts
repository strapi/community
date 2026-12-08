import type { UID } from "@strapi/strapi";

/**
 * Every content type a community member can submit, own, and manage from
 * the web app's "Submissions" settings tab. Routes, listings, the delete
 * cascade and the related-content endpoints all iterate this list instead
 * of hardcoding each type, so adding a new submittable type is one entry
 * here (plus its schema, router policy and moderation config).
 *
 * Factored out of the utils barrel (`./index`) so `cascade-delete.ts` can
 * import it without a circular import.
 */
export interface SubmissionTypeConfig {
  /** Singular key used in route handler names, e.g. `getSkill`. */
  key: "package" | "template" | "showcase" | "skill";
  uid: UID.ContentType;
  /** URL segment and response key, e.g. `/skills/:documentId/submission`. */
  plural: "packages" | "templates" | "showcases" | "skills";
  /** The single media field shown as the list thumbnail and on the edit form. */
  imageField: "icon" | "preview_image" | "image";
  /** URL segment of the image replace route, e.g. `/packages/:id/icon`. */
  imageRoute: string;
  /** Has a `maintainers` relation to `plugin::better-auth.user`. */
  hasMaintainers: boolean;
  /** Has a webtools `url_alias` (i.e. a public detail page on the web app). */
  hasUrlAlias: boolean;
  /** Has a `security_reviews` relation to clean up on delete. */
  hasSecurityReviews: boolean;
}

export const SUBMISSION_TYPES: readonly SubmissionTypeConfig[] = [
  {
    key: "package",
    uid: "api::package.package",
    plural: "packages",
    imageField: "icon",
    imageRoute: "icon",
    hasMaintainers: true,
    hasUrlAlias: true,
    hasSecurityReviews: true,
  },
  {
    key: "template",
    uid: "api::template.template",
    plural: "templates",
    imageField: "preview_image",
    imageRoute: "preview-image",
    hasMaintainers: true,
    hasUrlAlias: true,
    hasSecurityReviews: true,
  },
  {
    key: "showcase",
    uid: "api::showcase.showcase",
    plural: "showcases",
    imageField: "image",
    imageRoute: "image",
    hasMaintainers: false,
    hasUrlAlias: false,
    hasSecurityReviews: false,
  },
  {
    key: "skill",
    uid: "api::skill.skill",
    plural: "skills",
    imageField: "icon",
    imageRoute: "icon",
    hasMaintainers: true,
    hasUrlAlias: true,
    hasSecurityReviews: false,
  },
];

export function getSubmissionType(uid: UID.ContentType): SubmissionTypeConfig {
  const found = SUBMISSION_TYPES.find((type) => type.uid === uid);
  if (!found) throw new Error(`Unsupported content type: ${uid}`);
  return found;
}

/** `{ packages: T, templates: T, … }` — one entry per submission type. */
export async function mapSubmissionTypes<T>(
  fn: (type: SubmissionTypeConfig) => Promise<T>,
): Promise<Record<SubmissionTypeConfig["plural"], T>> {
  const values = await Promise.all(SUBMISSION_TYPES.map(fn));
  return Object.fromEntries(
    SUBMISSION_TYPES.map((type, i) => [type.plural, values[i]]),
  ) as Record<SubmissionTypeConfig["plural"], T>;
}
