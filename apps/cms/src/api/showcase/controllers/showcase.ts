/**
 * showcase controller
 */

import { factories } from "@strapi/strapi";
import { submissionUpdate } from "../../../lib/submission-update";

const READ_ONLY_FIELDS = [] as const;

const EDITABLE_FIELDS = [
  "title",
  "url",
  "description",
  // "image" — only changes through `POST /showcases/:documentId/image`,
  // never by id here (see the same note on `icon` in the package controller).
  "categories",
] as const;

export default factories.createCoreController("api::showcase.showcase", () => ({
  /** PUT /api/showcases/:id — the web app's "Submissions" edit form. */
  async update(ctx) {
    return submissionUpdate(ctx, {
      uid: "api::showcase.showcase",
      readOnly: READ_ONLY_FIELDS,
      editable: EDITABLE_FIELDS,
      coreUpdate: () => super.update(ctx),
    });
  },
}));
