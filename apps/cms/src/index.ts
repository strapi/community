import type { Core } from "@strapi/strapi";
import { refreshImpersonationAdmins } from "./lib/auth-impersonation";
import { registerPartnerSync } from "./lib/partner-application/sync";
import { migrateProfileLinks } from "./migration/profile-links";
import { seedEmailTemplates } from "./seed/email-templates";
import { seedRoadmapPage } from "./seed/roadmap-page";
import { seedSkillCategories } from "./seed/skill-categories";
import { seedSkillUrlPattern } from "./seed/skill-url-pattern";
export default {
  register(/* { strapi }: { strapi: Core.Strapi } */) {},

  async bootstrap({ strapi }: { strapi: Core.Strapi }) {
    await seedRoadmapPage(strapi);
    await seedSkillUrlPattern(strapi);
    await seedSkillCategories(strapi);
    await seedEmailTemplates(strapi);

    // Seed the impersonation admin allowlist from the Strapi team org's
    // owner/admin members; kept current afterwards by the org member hooks in
    // `lib/auth.ts`. Isolated so a failure here never takes down the whole
    // CMS — impersonation just stays off.
    try {
      await refreshImpersonationAdmins();
    } catch (error) {
      strapi.log.error(
        `[impersonation] failed to seed admin user ids: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }

    registerPartnerSync(strapi);

    if (process.env.ENABLE_MIGRATION !== "true") {
      return;
    }

    await migrateProfileLinks();
  },
};
