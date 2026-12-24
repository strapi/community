/**
 * organization controller
 */

import { factories } from "@strapi/strapi";
import { fromNodeHeaders } from "better-auth/node";
import {
  isPartnerFormConfigured,
  submitPartnerForm,
} from "../../../lib/partner-application/hubspot";
import { buildSubmission } from "../../../lib/partner-application/rules";
import {
  getPluginService,
  organizationProfileFields,
  pickProfileLinks,
  validateProfileData,
} from "../utils";

const MAX_LOGO_SIZE = 2 * 1024 * 1024;

export default factories.createCoreController(
  "plugin::better-auth.organization",
  () => ({
    async relatedContent(ctx) {
      const { id } = ctx.params;

      const service = getPluginService("organization");

      const [packages, templates, skills] = await Promise.all([
        service.getRelatedContent({
          organizationId: id,
          uid: "api::package.package",
          query: ctx.query,
        }),
        service.getRelatedContent({
          organizationId: id,
          uid: "api::template.template",
          query: ctx.query,
        }),
        service.getRelatedContent({
          organizationId: id,
          uid: "api::skill.skill",
          query: ctx.query,
        }),
      ]);

      // Document-service results — strip `private` attributes (e.g.
      // `submitter_ip`, a populated owner's `email`) the core controllers'
      // `sanitizeOutput` would otherwise have removed.
      ctx.body = {
        packages: await strapi.contentAPI.sanitize.output(
          packages,
          strapi.getModel("api::package.package"),
        ),
        templates: await strapi.contentAPI.sanitize.output(
          templates,
          strapi.getModel("api::template.template"),
        ),
        skills: await strapi.contentAPI.sanitize.output(
          skills,
          strapi.getModel("api::skill.skill"),
        ),
      };
    },
    /**
     * GET /organizations/mine — organizations the caller may submit
     * content on behalf of (owner/admin, or a member where the org lets
     * all members submit). Used by the plugin/template submission forms'
     * "Submit as" selector, scoped to the caller (via their better-auth
     * session), not a specific org — so there's no `is-organization-*`
     * policy to apply here, only `is-authenticated`.
     */
    async mine(ctx) {
      const session = ctx.state.betterAuthSession;

      const organizations = await getPluginService(
        "organization",
      ).getSubmittable({
        userId: session.user.id,
      });

      ctx.body = organizations;
    },

    /**
     * GET /organizations/partners — partner organizations the caller is
     * a member of, i.e. whose partner portal they can open. Scoped
     * to the caller like `mine`, so only `is-authenticated` applies.
     */
    async partners(ctx) {
      const session = ctx.state.betterAuthSession;

      const organizations = await getPluginService(
        "organization",
      ).getPartnerPortals({
        userId: session.user.id,
      });

      ctx.body = organizations;
    },

    /**
     * GET /organizations/:id/partner-portal — the partner portal's gated
     * content, filtered by the organization's partner level. Gated by
     * the `is-authenticated` and `is-organization-member` policies.
     */
    async partnerPortal(ctx) {
      const { id } = ctx.params;

      const portal = await getPluginService("organization").getPartnerPortal({
        organizationId: id,
      });
      if (!portal) return ctx.notFound();

      ctx.body = portal;
    },

    /**
     * GET /organizations/:id/partner-portal/resources/:slug — a single
     * partner resource, including its body. Same policies as
     * `partnerPortal`.
     */
    async partnerResource(ctx) {
      const { id, slug } = ctx.params;

      const resource = await getPluginService(
        "organization",
      ).getPartnerResource({ organizationId: id, slug });
      if (!resource) return ctx.notFound();

      ctx.body = resource;
    },

    /**
     * GET /organizations/partner-applications — organizations the caller
     * is an owner/admin of, with where each one stands in the partner
     * program. `enabled` is false until the HubSpot form is configured,
     * which keeps every "become a partner" entry point hidden.
     */
    async partnerApplications(ctx) {
      const session = ctx.state.betterAuthSession;

      ctx.body = {
        enabled: isPartnerFormConfigured(),
        organizations: await getPluginService(
          "organization",
        ).getPartnerApplications({ userId: session.user.id }),
      };
    },

    /**
     * POST /organizations/:id/partner-application — sends the application
     * to HubSpot's partner form. This never grants access: the partner sync
     * (`lib/partner-application/sync.ts`) does, once it's approved in
     * HubSpot. Gated by the `is-authenticated` and `is-organization-owner`
     * policies.
     */
    async applyForPartnership(ctx) {
      if (!isPartnerFormConfigured()) return ctx.notFound();

      const { id } = ctx.params;
      const { user } = ctx.state.betterAuthSession;
      const service = getPluginService("organization");

      const organization = await service.getPartnerApplicationState({
        organizationId: id,
      });
      if (!organization) return ctx.notFound();
      if (organization.partner) {
        return ctx.badRequest("This organization is already a partner.");
      }
      // A declined application is reopened in HubSpot, not by applying again.
      if (organization.partner_application_status) {
        return ctx.badRequest("This organization has already applied.");
      }

      // The email always comes from the session, never from the form, and
      // must be verified: the sync matches the application to a HubSpot
      // company by its domain.
      if (!user.emailVerified) {
        return ctx.badRequest("Verify your email address before applying.");
      }
      const submission = buildSubmission({
        answers: ctx.request.body ?? {},
        email: user.email,
        pageUri: `${process.env.WEBSITE_URL?.replace(/\/+$/, "")}/submit/partner`,
      });
      if ("errors" in submission) {
        return ctx.badRequest(submission.errors.join(" "));
      }

      try {
        await submitPartnerForm(submission.payload);
      } catch (error) {
        strapi.log.error(
          `[partner-application] submission for organization ${id} failed: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
        return ctx.badRequest(
          "We couldn't send your application. Please try again later.",
        );
      }

      await service.markPartnerApplicationPending({
        documentId: organization.documentId,
        email: user.email,
      });

      ctx.body = { status: "pending" };
    },

    async members(ctx) {
      const { id } = ctx.params;

      const service = getPluginService("organization");

      const members = await service.getMembers({
        organizationId: id,
        query: ctx.query,
      });

      // Strips private user fields (`email`) — see `relatedContent`.
      ctx.body = await strapi.contentAPI.sanitize.output(
        members,
        strapi.getModel("plugin::better-auth.user"),
      );
    },

    /**
     * PUT /organizations/:id/profile — used by the web app's organization
     * "Profile" tab. Gated by the `is-authenticated` and
     * `is-organization-owner` policies.
     */
    async updateProfile(ctx) {
      const { id } = ctx.params;
      const body = ctx.request.body ?? {};

      const data = Object.fromEntries(
        organizationProfileFields
          .filter((field) => field in body)
          .map((field) => [
            field,
            field === "links" ? pickProfileLinks(body.links) : body[field],
          ]),
      );

      const errors = validateProfileData(data);
      if (errors.length > 0) return ctx.badRequest(errors.join(" "));

      const service = getPluginService("organization");

      const profile = await service.updateProfile({
        organizationId: id,
        data,
      });

      ctx.body = profile;
    },

    /**
     * POST /organizations/logo — used by better-auth-ui's
     * `organization.logo.upload` config. Gated by the `is-authenticated`
     * policy; not organization-scoped, since better-auth-ui doesn't tell
     * us which org the logo is for until the follow-up
     * `organization.update` call (which better-auth itself already
     * restricts to owners/admins of that org).
     */
    async uploadLogo(ctx) {
      const session = ctx.state.betterAuthSession;

      const uploaded = ctx.request.files?.file;
      const file = Array.isArray(uploaded) ? uploaded[0] : uploaded;
      if (!file) return ctx.badRequest("No file provided.");
      if (!file.mimetype?.startsWith("image/")) {
        return ctx.badRequest("Logo must be an image.");
      }
      if (file.size > MAX_LOGO_SIZE) {
        return ctx.badRequest("Logo must be smaller than 2 MB.");
      }

      const uploadedFile = await getPluginService("organization").uploadLogo({
        userId: session.user.id,
        file,
      });

      ctx.body = { url: uploadedFile.url };
    },

    /**
     * DELETE /organizations/logo — used by better-auth-ui's
     * `organization.logo.delete` config.
     */
    async deleteLogo(ctx) {
      const session = ctx.state.betterAuthSession;

      const { url } = ctx.request.body ?? {};
      if (!url) return ctx.badRequest("Missing url.");

      const deleted = await getPluginService("organization").deleteLogo({
        userId: session.user.id,
        url,
        headers: fromNodeHeaders(ctx.request.headers),
      });
      if (!deleted) return ctx.notFound();

      ctx.body = { success: true };
    },
  }),
);
