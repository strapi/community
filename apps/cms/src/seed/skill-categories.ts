import type { Core } from "@strapi/strapi";

const uid = "api::skill-category.skill-category" as const;

const CATEGORIES: Array<{ name: string; slug: string; description: string }> = [
  {
    name: "Content Modeling",
    slug: "content-modeling",
    description:
      "Design and evolve content types, components, dynamic zones and relations.",
  },
  {
    name: "Plugin Development",
    slug: "plugin-development",
    description:
      "Scaffold, build and maintain Strapi plugins, from admin panel extensions to server logic.",
  },
  {
    name: "API & Integrations",
    slug: "api-integrations",
    description:
      "Work with the REST and GraphQL APIs, webhooks and third-party services.",
  },
  {
    name: "Frontend Integration",
    slug: "frontend-integration",
    description:
      "Connect Strapi to frontend frameworks like Next.js, Nuxt, Astro and others.",
  },
  {
    name: "Data & Migrations",
    slug: "data-migrations",
    description:
      "Import, export, transform and migrate content and database schemas.",
  },
  {
    name: "Upgrades",
    slug: "upgrades",
    description:
      "Move projects and plugins between Strapi versions and resolve breaking changes.",
  },
  {
    name: "Deployment & DevOps",
    slug: "deployment-devops",
    description:
      "Deploy, configure and operate Strapi across hosting platforms and CI/CD pipelines.",
  },
  {
    name: "Security & Permissions",
    slug: "security-permissions",
    description:
      "Set up authentication, roles, permissions and harden your Strapi project.",
  },
  {
    name: "Testing & Debugging",
    slug: "testing-debugging",
    description:
      "Write tests, diagnose issues and improve the performance of Strapi projects.",
  },
  {
    name: "Content Operations",
    slug: "content-operations",
    description:
      "Help editors write, translate, review and publish content in Strapi.",
  },
];

/**
 * Creates the initial skill categories when there are none yet. After that
 * they're managed in the admin panel: categories that are renamed or
 * deleted there are left alone on the next boot.
 */
export async function seedSkillCategories(strapi: Core.Strapi): Promise<void> {
  const count = await strapi.documents(uid).count({});
  if (count > 0) return;

  for (const category of CATEGORIES) {
    await strapi.documents(uid).create({ data: category });
  }

  strapi.log.info(`[seed] Created ${CATEGORIES.length} skill categories`);
}
