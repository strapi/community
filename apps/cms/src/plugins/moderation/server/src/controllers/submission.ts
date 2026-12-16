import type { UID } from "@strapi/strapi";
import { errors } from "@strapi/utils";
import { fromNodeHeaders } from "better-auth/node";
import {
  canSubmitForOrganization,
  getSubmissionType,
  sanitizeIfSvg,
} from "../../../../../extensions/better-auth/utils";
import type { ModerationContentTypeConfig } from "../config";

const svc = (strapi) => strapi.plugin("moderation").service("submission");

const MAX_SUBMISSION_IMAGE_SIZE = 2 * 1024 * 1024;

/** The submit form's body: JSON, or multipart with `data` as a JSON string. */
function parseSubmissionBody(ctx) {
  const raw = ctx.request.body?.data ?? ctx.request.body;
  if (typeof raw !== "string") return raw ?? null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export default ({ strapi }) => ({
  // ── Config ───────────────────────────────────────────────────────────────

  /** GET /moderation/config — returns configured content types for the admin UI */
  async getConfig(ctx) {
    ctx.body = { data: svc(strapi).getAllConfigs() };
  },

  // ── Submission creation (content-api) ───────────────────────────────────

  /**
   * POST /api/moderation/:plural/submit — gated by `is-authenticated`
   * (see routes/index.ts), so the submitter is always the caller's own
   * better-auth session, never a client-supplied identity. The *owner*
   * is client-supplied (`owner_type`/`owner_id` in the body) — either
   * the submitter themself, or an organization, but only one the
   * submitter may submit for: one they administer, or one they're a
   * member of whose `submission_policy` lets all members submit (see
   * `canSubmitForOrganization`).
   *
   * The logo/screenshot comes in as the multipart `image` file and is
   * uploaded here, behind the same session check. A media id in the body
   * is ignored, so a submission can't point at someone else's file.
   */
  async create(ctx) {
    const { plural } = ctx.params;
    let ctConfig: ModerationContentTypeConfig | null;
    try {
      ctConfig = svc(strapi).getConfigByPlural(plural);
    } catch {
      return ctx.notFound(`No content type configured for '${plural}'`);
    }

    const body = parseSubmissionBody(ctx);
    if (!body) return ctx.badRequest("Invalid submission data.");

    if (!body.submitter_agreed_to_terms) {
      return ctx.badRequest("You must agree to the terms before submitting.");
    }

    const submitterIp =
      ctx.request.headers["x-forwarded-for"]?.split(",")[0]?.trim() ||
      ctx.request.ip ||
      null;

    const { user } = ctx.state.betterAuthSession;

    let owner: { id: string | number; __type: string };
    if (body?.owner_type === "plugin::better-auth.organization") {
      const organizationId = body?.owner_id;
      if (!organizationId) {
        return ctx.badRequest("An organization must be selected.");
      }
      const allowed = await canSubmitForOrganization(
        fromNodeHeaders(ctx.request.headers),
        user.id,
        String(organizationId),
      );
      if (!allowed) {
        return ctx.forbidden(
          "You don't have permission to submit on behalf of this organization.",
        );
      }
      owner = {
        id: organizationId,
        __type: "plugin::better-auth.organization",
      };
    } else {
      owner = { id: user.id, __type: "plugin::better-auth.user" };
    }

    const { imageField } = getSubmissionType(ctConfig.uid as UID.ContentType);
    delete body[imageField];

    const uploaded = ctx.request.files?.image;
    const imageFile = Array.isArray(uploaded) ? uploaded[0] : uploaded;
    let uploadedImage: { id: number } | null = null;
    if (imageFile) {
      if (!imageFile.mimetype?.startsWith("image/")) {
        return ctx.badRequest("The image must be an image file.");
      }
      if (imageFile.size > MAX_SUBMISSION_IMAGE_SIZE) {
        return ctx.badRequest("The image must be smaller than 2 MB.");
      }
      await sanitizeIfSvg(imageFile);
      [uploadedImage] = await strapi
        .plugin("upload")
        .service("upload")
        .upload({
          data: { fileInfo: { name: `${imageField}-${plural}` } },
          files: imageFile,
        });
      body[imageField] = uploadedImage?.id ?? null;
    }

    try {
      const submission = await svc(strapi).createSubmission(
        ctConfig.uid,
        body,
        submitterIp,
        { id: user.id, email: user.email, name: user.name },
        owner,
      );
      ctx.created({ data: { documentId: submission.documentId } });
    } catch (err) {
      // Don't leave an orphaned upload behind a failed submission.
      if (uploadedImage) {
        await strapi
          .plugin("upload")
          .service("upload")
          .remove(uploadedImage)
          .catch(() => {});
      }

      // A content-type schema violation (e.g. description too long) is the
      // caller's fault, not ours — surface its message as a 400 rather than
      // masking it behind the generic 500 below.
      if (err instanceof errors.ValidationError) {
        return ctx.badRequest(err.message);
      }

      strapi.log.error(
        `[moderation] Submission create error: ${(err as Error).message}`,
      );
      ctx.internalServerError("Failed to create submission.");
    }
  },

  // ── Admin list / detail ──────────────────────────────────────────────────

  /** GET /moderation/:plural/submissions */
  async find(ctx) {
    const { plural } = ctx.params;
    let ctConfig: ModerationContentTypeConfig | null;
    try {
      ctConfig = svc(strapi).getConfigByPlural(plural);
    } catch {
      return ctx.notFound();
    }

    const { status, page, pageSize } = ctx.query as Record<string, string>;
    const submissions = await svc(strapi).listSubmissions(ctConfig.uid, {
      status,
      page: Number(page) || 1,
      pageSize: Number(pageSize) || 25,
    });
    ctx.body = { data: submissions };
  },

  /** GET /moderation/:plural/submissions/:documentId */
  async findOne(ctx) {
    const { plural, documentId } = ctx.params;
    let ctConfig: ModerationContentTypeConfig | null;
    try {
      ctConfig = svc(strapi).getConfigByPlural(plural);
    } catch {
      return ctx.notFound();
    }

    const submission = await svc(strapi).getSubmission(
      ctConfig.uid,
      documentId,
    );
    if (!submission) return ctx.notFound("Submission not found.");
    ctx.body = { data: submission };
  },

  // ── Review actions (admin) ───────────────────────────────────────────────

  /** PUT /moderation/:plural/submissions/:documentId/review */
  async updateReview(ctx) {
    const { plural, documentId } = ctx.params;
    let ctConfig: ModerationContentTypeConfig | null;
    try {
      ctConfig = svc(strapi).getConfigByPlural(plural);
    } catch {
      return ctx.notFound();
    }

    const body = ctx.request.body?.data ?? ctx.request.body;
    try {
      await svc(strapi).updateReview(ctConfig.uid, documentId, body);
      ctx.body = { data: { ok: true } };
    } catch (err) {
      ctx.badRequest((err as Error).message);
    }
  },

  /** POST /moderation/:plural/submissions/:documentId/publish */
  async publish(ctx) {
    const { plural, documentId } = ctx.params;
    let ctConfig: ModerationContentTypeConfig | null;
    try {
      ctConfig = svc(strapi).getConfigByPlural(plural);
    } catch {
      return ctx.notFound();
    }

    try {
      const result = await svc(strapi).publish(ctConfig.uid, documentId);
      ctx.body = { data: result };
    } catch (err) {
      ctx.badRequest((err as Error).message);
    }
  },

  /** POST /moderation/:plural/submissions/:documentId/decide */
  async decide(ctx) {
    const { plural, documentId } = ctx.params;
    let ctConfig: ModerationContentTypeConfig | null;
    try {
      ctConfig = svc(strapi).getConfigByPlural(plural);
    } catch {
      return ctx.notFound();
    }

    const body = ctx.request.body?.data ?? ctx.request.body;
    const { status, reason, feedback } = body ?? {};

    try {
      const updated = await svc(strapi).decide(ctConfig.uid, documentId, {
        status,
        reason,
        feedback,
      });
      ctx.body = { data: updated };
    } catch (err) {
      ctx.badRequest((err as Error).message);
    }
  },

  // ── Security scan (admin) — hardcoded to api::package.package ───────────

  /** POST /moderation/:plural/submissions/:documentId/run-security-scan */
  async runSecurityScan(ctx) {
    const { documentId } = ctx.params;
    try {
      const result = await svc(strapi).triggerSecurityScan(documentId);
      ctx.body = { data: result };
    } catch (err) {
      ctx.badRequest((err as Error).message);
    }
  },

  // ── Security scan callbacks (content-api) ───────────────────────────────

  /** POST /api/moderation/:plural/:documentId/security-scan-result */
  async updateSecurityScan(ctx) {
    const { documentId } = ctx.params;
    const body = ctx.request.body?.data ?? ctx.request.body;
    const { stage, result, status } = body ?? {};

    try {
      const updated = await svc(strapi).updateSecurityScanResult(documentId, {
        stage,
        result,
        status,
      });
      ctx.body = { data: updated };
    } catch (err) {
      ctx.badRequest((err as Error).message);
    }
  },

  /** GET /api/moderation/:plural/stale-scans?cutoff=<ISO> */
  async listStaleScans(ctx) {
    const { cutoff } = ctx.query as { cutoff?: string };
    if (!cutoff) return ctx.badRequest("cutoff query param is required");
    try {
      const results = await svc(strapi).listStaleScans({ cutoff });
      ctx.body = { data: results };
    } catch (err) {
      ctx.internalServerError((err as Error).message);
    }
  },
});
