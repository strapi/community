import type { Core } from "@strapi/strapi";

const uid = "api::skill.skill" as const;

/**
 * Gives skills their public URL (`/marketplace/<slug>`, alongside packages
 * and templates), resolved by the web app's catch-all route. Created once,
 * then managed in the webtools settings like every other URL pattern.
 */
export async function seedSkillUrlPattern(strapi: Core.Strapi): Promise<void> {
  const existing = await strapi
    .documents("plugin::webtools.url-pattern")
    .findFirst({ filters: { contenttype: uid } });

  if (existing) return;

  await strapi.documents("plugin::webtools.url-pattern").create({
    data: {
      contenttype: uid,
      pattern: "/marketplace/[slug]",
      languages: [],
    },
  });

  const count = await strapi
    .plugin("webtools")
    .service("bulk-generate")
    .generateUrlAliases({ types: [uid], generationType: "only_missing" });

  strapi.log.info(
    `[seed] Created skill URL pattern, generated ${count} aliases`,
  );
}
