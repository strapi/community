/**
 * user controller
 */

import { factories } from "@strapi/strapi";
import { fromNodeHeaders } from "better-auth/node";
import { withPublicMemberFilters } from "../../../lib/members";
import {
  getPluginService,
  pickProfileLinks,
  userProfileFields,
  validateProfileData,
} from "../utils";

const MAX_AVATAR_SIZE = 2 * 1024 * 1024;

export default factories.createCoreController(
  "plugin::better-auth.user",
  () => ({
    /**
     * GET /users — public listings (e.g. "newest members") only include
     * members that are allowed a public presence. See `lib/members`.
     */
    async find(ctx) {
      ctx.query = {
        ...ctx.query,
        filters: withPublicMemberFilters(ctx.query.filters),
      };

      return super.find(ctx);
    },

    /**
     * GET /users/:id — 404s for members without a public presence, so they
     * don't get a profile page. See `lib/members`.
     */
    async findOne(ctx) {
      ctx.query = {
        ...ctx.query,
        filters: withPublicMemberFilters(ctx.query.filters),
      };

      const response = await super.findOne(ctx);
      if (!response?.data) return ctx.notFound();

      return response;
    },

    async relatedContent(ctx) {
      const { id } = ctx.params;

      const service = getPluginService("user");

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
     * GET /users/me/profile — used by the web app's personal "Profile"
     * tab. Gated by the `is-authenticated` policy.
     */
    async getProfile(ctx) {
      const session = ctx.state.betterAuthSession;

      const profile = await getPluginService("user").getProfile({
        userId: session.user.id,
      });

      ctx.body = profile ?? {};
    },

    /**
     * PUT /users/me/profile — used by the web app's personal "Profile"
     * tab. Gated by the `is-authenticated` policy.
     */
    async updateProfile(ctx) {
      const session = ctx.state.betterAuthSession;
      const body = ctx.request.body ?? {};

      const data = Object.fromEntries(
        userProfileFields
          .filter((field) => field in body)
          .map((field) => [
            field,
            field === "links" ? pickProfileLinks(body.links) : body[field],
          ]),
      );

      const errors = validateProfileData(data);
      if (errors.length > 0) return ctx.badRequest(errors.join(" "));

      const profile = await getPluginService("user").updateProfile({
        userId: session.user.id,
        data,
      });

      ctx.body = profile;
    },

    /**
     * POST /users/me/avatar — used by better-auth-ui's `avatar.upload`
     * config. Gated by the `is-authenticated` policy, which populates
     * `ctx.state.betterAuthSession`.
     */
    async uploadAvatar(ctx) {
      const session = ctx.state.betterAuthSession;

      const uploaded = ctx.request.files?.file;
      const file = Array.isArray(uploaded) ? uploaded[0] : uploaded;
      if (!file) return ctx.badRequest("No file provided.");
      if (!file.mimetype?.startsWith("image/")) {
        return ctx.badRequest("Avatar must be an image.");
      }
      if (file.size > MAX_AVATAR_SIZE) {
        return ctx.badRequest("Avatar must be smaller than 2 MB.");
      }

      const uploadedFile = await getPluginService("user").uploadAvatar({
        userId: session.user.id,
        file,
      });

      ctx.body = { url: uploadedFile.url };
    },

    /**
     * DELETE /users/me/avatar — used by better-auth-ui's `avatar.delete`
     * config. Gated by the `is-authenticated` policy, which populates
     * `ctx.state.betterAuthSession`.
     */
    async deleteAvatar(ctx) {
      const session = ctx.state.betterAuthSession;

      const { url } = ctx.request.body ?? {};
      if (!url) return ctx.badRequest("Missing url.");

      const deleted = await getPluginService("user").deleteAvatar({
        userId: session.user.id,
        url,
        headers: fromNodeHeaders(ctx.request.headers),
      });
      if (!deleted) return ctx.notFound();

      ctx.body = { success: true };
    },
  }),
);
