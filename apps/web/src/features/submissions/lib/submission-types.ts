/**
 * Every content type a community member can submit and manage from the
 * "Submissions" settings tab, with the per-type differences the list and
 * edit form need. Mirrors `SUBMISSION_TYPES` in the CMS
 * (apps/cms/src/extensions/better-auth/utils/submission-types.ts), which
 * generates the matching `/<plural>/:documentId/...` routes.
 */
export const SUBMISSION_TYPES = [
  "package",
  "template",
  "showcase",
  "skill",
] as const;

export type SubmissionType = (typeof SUBMISSION_TYPES)[number];

export type SubmissionTypeConfig = {
  plural: "packages" | "templates" | "showcases" | "skills";
  /** Lowercase noun for copy, e.g. "You don't own this skill". */
  noun: string;
  /** CMS field holding the display name — showcases use `title`. */
  nameField: "name" | "title";
  /** CMS media field shown as the thumbnail. */
  imageField: "icon" | "preview_image" | "image";
  /** URL segment of the image replace route. */
  imageRoute: string;
  imageLabel: string;
  /** Optional/required external link field, e.g. a template's demo URL. */
  link: {
    field: "preview_link" | "url";
    label: string;
    required: boolean;
  } | null;
  descriptionRequired: boolean;
  /** Where an auto-synced readme comes from, or `null` for no readme. */
  readmeSource: string | null;
  hasRepository: boolean;
  hasPackageLocation: boolean;
  /** Has a public detail page on this site. */
  hasPage: boolean;
  list: { title: string; submitLabel: string; submitHref: string };
};

export const SUBMISSION_TYPE_CONFIG: Record<
  SubmissionType,
  SubmissionTypeConfig
> = {
  package: {
    plural: "packages",
    noun: "package",
    nameField: "name",
    imageField: "icon",
    imageRoute: "icon",
    imageLabel: "Logo",
    link: null,
    descriptionRequired: true,
    readmeSource: "package registry",
    hasRepository: true,
    hasPackageLocation: true,
    hasPage: true,
    list: {
      title: "Plugins, providers & tools",
      submitLabel: "Submit package",
      submitHref: "/submit/plugin",
    },
  },
  template: {
    plural: "templates",
    noun: "template",
    nameField: "name",
    imageField: "preview_image",
    imageRoute: "preview-image",
    imageLabel: "Preview image",
    link: { field: "preview_link", label: "Preview URL", required: false },
    descriptionRequired: false,
    readmeSource: "git repository",
    hasRepository: true,
    hasPackageLocation: false,
    hasPage: true,
    list: {
      title: "Templates",
      submitLabel: "Submit template",
      submitHref: "/submit/template",
    },
  },
  showcase: {
    plural: "showcases",
    noun: "showcase",
    nameField: "title",
    imageField: "image",
    imageRoute: "image",
    imageLabel: "Screenshot",
    link: { field: "url", label: "Live URL", required: true },
    descriptionRequired: true,
    readmeSource: null,
    hasRepository: false,
    hasPackageLocation: false,
    hasPage: false,
    list: {
      title: "Showcases",
      submitLabel: "Submit showcase",
      submitHref: "/submit/showcase",
    },
  },
  skill: {
    plural: "skills",
    noun: "skill",
    nameField: "name",
    imageField: "icon",
    imageRoute: "icon",
    imageLabel: "Logo",
    link: null,
    descriptionRequired: true,
    readmeSource:
      "git repository (the SKILL.md for a single skill, otherwise the README)",
    hasRepository: true,
    hasPackageLocation: false,
    hasPage: true,
    list: {
      title: "Skills",
      submitLabel: "Submit skill",
      submitHref: "/submit/skill",
    },
  },
};

export function isSubmissionType(value: unknown): value is SubmissionType {
  return (SUBMISSION_TYPES as readonly unknown[]).includes(value);
}

/**
 * Maps a raw CMS submission onto the shape the list and edit form use —
 * see `SubmissionSummary`/`SubmissionDetail`.
 */
export function normalizeSubmission<T>(
  type: SubmissionType,
  raw: Record<string, unknown>,
): T {
  const config = SUBMISSION_TYPE_CONFIG[type];
  return {
    ...raw,
    name: (raw[config.nameField] as string | undefined) ?? "",
    image: (raw[config.imageField] as { url: string } | null) ?? null,
    link: config.link ? ((raw[config.link.field] as string) ?? null) : null,
    url: config.hasPage ? ((raw.url as string | null) ?? null) : null,
    categories: raw.categories ?? [],
    maintainers: raw.maintainers ?? [],
  } as T;
}
