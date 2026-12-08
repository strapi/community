import { SUBMISSION_TYPES } from "../utils/submission-types";

const capitalize = (value: string) =>
  value.charAt(0).toUpperCase() + value.slice(1);

const ownerPolicy = (uid: string) => ({
  name: "plugin::better-auth.is-content-owner",
  config: { uid },
});

const routeConfig = (policies: unknown[]) => ({
  auth: false as const,
  policies: ["plugin::better-auth.is-authenticated", ...policies],
  middlewares: [],
  prefix: "",
});

/**
 * Per-type routes, generated from `SUBMISSION_TYPES` (handlers in
 * `controllers/submissions.ts` are generated from the same list):
 *
 * - `GET /<plural>/:documentId/submission` — read side of the edit form.
 *   Deliberately gated by `is-authenticated` only, not `is-content-owner`:
 *   a maintainer (not just the owner) can view a submission read-only.
 *   The controller itself enforces owner-or-maintainer visibility and
 *   tags the response with `isOwner`.
 * - `GET /<plural>/:documentId/can-edit` — backs the "Edit" button on the
 *   public page; `is-authenticated` only, since the caller is asking
 *   "can I edit this?" and must get `{ canEdit: false }` rather than 403.
 * - `POST /<plural>/:documentId/<imageRoute>` — replace the image.
 * - `DELETE /<plural>/:documentId/submission`.
 *
 * Ownership transfer (`POST /<plural>/:documentId/transfer`) is
 * temporarily disabled (route removed, not just gated) pending a consent
 * flow for the destination owner. As it stands, `transferOwnership` (see
 * services/submissions.ts) accepts any `ownerDocumentId`/`ownerType` the
 * caller supplies with no check that the destination user/org agreed to
 * it, and — since this is a `POST` route with no CSRF token, only a
 * cookie-based session — that was reachable via a forged cross-site form
 * submission, not just a deliberate call. The `transfer*` controller
 * actions, `transferOwnership` (service), and the
 * `OwnerPicker`/`transferSubmission` front-end code are left in place;
 * re-add a route per type once destination consent is implemented.
 */
const perTypeRoutes = SUBMISSION_TYPES.flatMap(
  ({ key, uid, plural, imageRoute }) => {
    const name = capitalize(key);
    return [
      {
        method: "GET",
        path: `/${plural}/:documentId/submission`,
        handler: `submissions.get${name}`,
        config: routeConfig([]),
      },
      {
        method: "GET",
        path: `/${plural}/:documentId/can-edit`,
        handler: `submissions.canEdit${name}`,
        config: routeConfig([]),
      },
      {
        method: "POST",
        path: `/${plural}/:documentId/${imageRoute}`,
        handler: `submissions.upload${name}Image`,
        config: routeConfig([ownerPolicy(uid)]),
      },
      {
        method: "DELETE",
        path: `/${plural}/:documentId/submission`,
        handler: `submissions.delete${name}`,
        config: routeConfig([ownerPolicy(uid)]),
      },
    ];
  },
);

export default {
  "content-api": {
    type: "content-api",
    routes: [
      {
        method: "GET",
        path: "/users/me/submissions",
        handler: "submissions.mine",
        config: {
          auth: false,
          policies: ["plugin::better-auth.is-authenticated"],
          middlewares: [],
          prefix: "",
        },
      },
      {
        // Any member of the org can *see* its submissions (read-only) —
        // only an owner/admin can actually edit one, which the controller
        // itself tags per-item as `isOwner`, and the write routes below
        // enforce separately via `is-content-owner`.
        method: "GET",
        path: "/organizations/:id/submissions",
        handler: "submissions.organizationMine",
        config: {
          auth: false,
          policies: [
            "plugin::better-auth.is-authenticated",
            "plugin::better-auth.is-organization-member",
          ],
          middlewares: [],
          prefix: "",
        },
      },
      {
        // Not nested under `/users/` — that prefix already has a public
        // `GET /users/:id` route, and this must not depend on route
        // registration order to avoid `:id` swallowing "by-slug" first.
        method: "GET",
        path: "/user-by-slug",
        handler: "submissions.findUserBySlug",
        config: {
          auth: false,
          policies: ["plugin::better-auth.is-authenticated"],
          middlewares: [],
          prefix: "",
        },
      },
      {
        // Same not-nested-under-`/organizations/` reasoning as above.
        method: "GET",
        path: "/organization-by-slug",
        handler: "submissions.findOrganizationBySlug",
        config: {
          auth: false,
          policies: ["plugin::better-auth.is-authenticated"],
          middlewares: [],
          prefix: "",
        },
      },
      ...perTypeRoutes,
    ],
  },
};
