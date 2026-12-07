/**
 * skill controller
 */

import { factories } from "@strapi/strapi";
import { submissionUpdate } from "../../../lib/submission-update";

const READ_ONLY_FIELDS = ["git_repository"] as const;

const EDITABLE_FIELDS = [
  "name",
  "description",
  // "icon" — only changes through
  // `POST /skills/:documentId/icon`, never by id here (see the
  // same note on `icon` in the package controller).
  "categories",
  // "maintainers" — not editable yet, same as packages/templates.
  "readme",
  "readme_auto_sync",
] as const;

export default factories.createCoreController("api::skill.skill", () => ({
  /** PUT /api/skills/:id — the web app's "Submissions" edit form. */
  async update(ctx) {
    return submissionUpdate(ctx, {
      uid: "api::skill.skill",
      readOnly: READ_ONLY_FIELDS,
      editable: EDITABLE_FIELDS,
      coreUpdate: () => super.update(ctx),
    });
  },
}));
