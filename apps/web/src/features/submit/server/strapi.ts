import "server-only";

export const ALLOWED_IMAGE_TYPES = [
  "image/png",
  "image/jpeg",
  "image/svg+xml",
  "image/webp",
  "image/gif",
];
export const MAX_LOGO_SIZE = 2 * 1024 * 1024;

export function str(value: FormDataEntryValue | null): string | null {
  if (!value || typeof value !== "string") return null;
  const t = value.trim();
  return t.length > 0 ? t : null;
}

export function parseCategories(raw: FormDataEntryValue | null): string[] {
  try {
    if (typeof raw === "string" && raw) return JSON.parse(raw) as string[];
  } catch {}
  return [];
}

/**
 * Syncing is the default (same as the edit form) — the submitted readme
 * is only kept when the submitter opted to edit it manually; otherwise
 * the package-info cron fills it from the registry/repository.
 */
export function readmeFields(formData: FormData) {
  const readme_auto_sync = formData.get("readme_auto_sync") !== "false";
  return {
    readme_auto_sync,
    readme: readme_auto_sync ? null : str(formData.get("readme")),
  };
}
