import type { UID } from "@strapi/strapi";

/**
 * Shared body of the owner-facing `update` override on moderated content
 * types (showcase, skill) — the web app's "Submissions" edit form writes
 * through the core `PUT /api/<plural>/:id` route, gated by the
 * `is-content-owner` policy on the router. See `api::package.package`'s
 * controller for the full reasoning behind each step:
 *
 * - edits are blocked until the submission is `approved` (entries without
 *   an `overall_status` predate moderation and stay editable);
 * - `readOnly` fields may be echoed back unchanged but never changed;
 * - everything not in `editable` is dropped;
 * - an already-published entry is republished so the edit goes live
 *   immediately, while an unapproved one stays a draft.
 */
export async function submissionUpdate(
  ctx,
  {
    uid,
    readOnly,
    editable,
    coreUpdate,
  }: {
    uid: UID.ContentType;
    readOnly: readonly string[];
    editable: readonly string[];
    coreUpdate: () => Promise<unknown>;
  },
) {
  const entry = ctx.state.contentEntry as Record<string, unknown>;
  const documentId = ctx.params.id as string;
  const incoming = (ctx.request.body?.data ?? {}) as Record<string, unknown>;

  if (entry.overall_status && entry.overall_status !== "approved") {
    return ctx.badRequest(
      "This submission cannot be edited until it has been approved.",
    );
  }

  for (const field of readOnly) {
    if (field in incoming && incoming[field] !== entry[field]) {
      return ctx.badRequest(`${field} cannot be changed.`);
    }
  }

  ctx.request.body.data = Object.fromEntries(
    Object.entries(incoming).filter(([key]) => editable.includes(key)),
  );

  const result = await coreUpdate();

  // `.publish()` only type-checks against a literal draftAndPublish uid.
  const documents = strapi.documents(uid as "api::skill.skill");
  const published = await documents.findOne({
    documentId,
    status: "published",
    fields: ["documentId"],
  });
  if (published) await documents.publish({ documentId });

  return result;
}
