import { isPublicMember } from "../src/lib/members";
import {
  mediaPopulate,
  namePopulate,
  transformHelpPage,
  transformMember,
  transformRoadmapItem,
  urlAliasPopulate,
  withOwner,
} from "../src/lib/search";

// n8n webhook path namespace. Each Strapi instance posts to "<namespace>/<event>",
// so duplicate workflow sets sharing one n8n instance (e.g. staging vs production)
// listen on distinct paths and never collide. Defaults to "strapi" (production).
const N8N_WEBHOOK_NS = process.env.N8N_WEBHOOK_NAMESPACE || "strapi";

export default ({ env }) => ({
  "better-auth-dashboard": {
    config: {
      // Registers this plugin's Better Auth admin/analytics tools on
      // Strapi's native MCP server (served at POST /mcp, enabled in
      // config/server.ts). MCP clients authenticate with an admin API
      // token whose role holds the matching Better Auth Dashboard perms.
      mcp: { enabled: true },
    },
  },
  email: {
    config: {
      provider: "@piksail/strapi-provider-email-mailpit",
      providerOptions: {
        baseUrl: env("MAILPIT_BASE_URL", "http://localhost:8025"),
      },
      settings: {
        defaultFrom: env("EMAIL_DEFAULT_FROM", "community@strapi.io"),
        defaultReplyTo: env("EMAIL_DEFAULT_REPLY_TO", "community@strapi.io"),
      },
    },
  },
  "owner-selector": {
    enabled: true,
    resolve: "./src/plugins/owner-selector",
  },
  "marketplace-analytics": {
    enabled: true,
    resolve: "./src/plugins/marketplace-analytics",
    config: {
      // Registers this plugin's analytics tools (submissions, partner
      // sign-ups) on Strapi's native MCP server (served at POST /mcp,
      // enabled in config/server.ts). MCP clients authenticate with an admin
      // API token whose role holds the "Marketplace Analytics → Read" perm.
      mcp: { enabled: true },
    },
  },
  moderation: {
    enabled: true,
    resolve: "./src/plugins/moderation",
    config: {
      contentTypes: [
        {
          uid: "api::package.package",
          singularName: "package",
          pluralName: "packages",
          label: "Plugins",
          categoryUid: "api::package-category.package-category",
          defaultFieldValues: {
            labels: { official: false, featured: false, paid: false },
          },
          submitFields: [
            "name",
            "slug",
            "description",
            "git_repository",
            "package_location",
            "type",
            "readme",
            "readme_auto_sync",
            "icon",
          ],
          checks: [
            "repo_public",
            "readme_exists",
            "mit_license",
            "strapi_peer_dep",
            "enterprise_competition",
          ],
          webhooks: {
            submissionReceived: `${N8N_WEBHOOK_NS}/plugin-submission-received`,
            approved: `${N8N_WEBHOOK_NS}/plugin-approved`,
            declined: `${N8N_WEBHOOK_NS}/plugin-declined`,
            changesRequested: `${N8N_WEBHOOK_NS}/plugin-changes-requested`,
          },
        },
        {
          uid: "api::template.template",
          singularName: "template",
          pluralName: "templates",
          label: "Templates",
          categoryUid: "api::template-category.template-category",
          defaultFieldValues: {
            labels: { official: false, featured: false, paid: false },
          },
          submitFields: [
            "name",
            "slug",
            "description",
            "git_repository",
            "preview_link",
            "readme",
            "readme_auto_sync",
            "preview_image",
          ],
          checks: ["repo_public", "readme_exists", "mit_license"],
          webhooks: {
            submissionReceived: `${N8N_WEBHOOK_NS}/template-submission-received`,
            approved: `${N8N_WEBHOOK_NS}/template-approved`,
            declined: `${N8N_WEBHOOK_NS}/template-declined`,
            changesRequested: `${N8N_WEBHOOK_NS}/template-changes-requested`,
          },
        },
        {
          uid: "api::showcase.showcase",
          singularName: "showcase",
          pluralName: "showcases",
          label: "Showcases",
          nameField: "title",
          liveUrlField: "url",
          listingPath: "/showcases",
          categoryUid: "api::showcase-category.showcase-category",
          submitFields: ["title", "url", "description", "image"],
          checks: ["url_reachable"],
          webhooks: {
            submissionReceived: `${N8N_WEBHOOK_NS}/showcase-submission-received`,
            approved: `${N8N_WEBHOOK_NS}/showcase-approved`,
            declined: `${N8N_WEBHOOK_NS}/showcase-declined`,
            changesRequested: `${N8N_WEBHOOK_NS}/showcase-changes-requested`,
          },
        },
        {
          uid: "api::skill.skill",
          singularName: "skill",
          pluralName: "skills",
          label: "Skills",
          categoryUid: "api::skill-category.skill-category",
          defaultFieldValues: {
            labels: { official: false, featured: false, paid: false },
          },
          submitFields: [
            "name",
            "slug",
            "description",
            "git_repository",
            "readme",
            "readme_auto_sync",
            "icon",
          ],
          checks: ["repo_public", "skill_md_exists"],
          webhooks: {
            submissionReceived: `${N8N_WEBHOOK_NS}/skill-submission-received`,
            approved: `${N8N_WEBHOOK_NS}/skill-approved`,
            declined: `${N8N_WEBHOOK_NS}/skill-declined`,
            changesRequested: `${N8N_WEBHOOK_NS}/skill-changes-requested`,
          },
        },
      ],
    },
  },
  "package-info": {
    enabled: true,
    resolve: "./src/plugins/package-info",
  },
  "roadmap-sync": {
    enabled: true,
    resolve: "./src/plugins/roadmap-sync",
  },
  // NOTE: meilisearch must be declared BEFORE webtools. Plugins register in the
  // key order of this file, and the first registered document middleware is the
  // outermost. Meilisearch has to wrap webtools so it indexes entries only after
  // webtools has generated/updated their url_alias.
  meilisearch: {
    enabled: env("ENABLE_MIGRATION") !== "true",
    config: {
      host: env("MEILISEARCH_HOST"),
      apiKey: env("MEILISEARCH_API_KEY"),
      package: {
        indexName: env("MEILISEARCH_PACKAGES_INDEX_NAME"),
        ...withOwner({
          fields: [
            "name",
            "description",
            "type",
            "stars",
            "monthly_downloads",
            "createdAt",
          ],
          populate: {
            icon: mediaPopulate,
            labels: true,
            url_alias: urlAliasPopulate,
            categories: namePopulate,
            integrations: namePopulate,
          },
        }),
        settings: {
          sortableAttributes: ["monthly_downloads", "stars", "createdAt"],
          searchableAttributes: ["name", "description"],
          filterableAttributes: [
            "type",
            "categories",
            "labels.featured",
            "labels.official",
            "labels.paid",
            "integrations",
          ],
        },
      },
      template: {
        indexName: env("MEILISEARCH_TEMPLATES_INDEX_NAME"),
        ...withOwner({
          fields: ["name", "description", "stars", "createdAt"],
          populate: {
            preview_image: mediaPopulate,
            labels: true,
            url_alias: urlAliasPopulate,
            integrations: namePopulate,
            categories: namePopulate,
          },
        }),
        settings: {
          sortableAttributes: ["monthly_downloads", "stars", "createdAt"],
          searchableAttributes: ["name", "description"],
          filterableAttributes: [
            "type",
            "categories",
            "integrations",
            "labels.featured",
            "labels.official",
            "labels.paid",
          ],
        },
      },
      skill: {
        indexName: env("MEILISEARCH_SKILLS_INDEX_NAME"),
        ...withOwner({
          fields: ["name", "description", "stars", "createdAt"],
          populate: {
            icon: mediaPopulate,
            labels: true,
            url_alias: urlAliasPopulate,
            categories: namePopulate,
          },
        }),
        settings: {
          sortableAttributes: ["stars", "createdAt"],
          searchableAttributes: ["name", "description"],
          filterableAttributes: [
            "categories",
            "labels.featured",
            "labels.official",
          ],
        },
      },
      showcase: {
        indexName: env("MEILISEARCH_SHOWCASES_INDEX_NAME"),
        entriesQuery: {
          fields: ["title", "url", "description", "createdAt", "publishedAt"],
          populate: { image: mediaPopulate, categories: namePopulate },
        },
        settings: {
          sortableAttributes: ["createdAt"],
          filterableAttributes: ["categories"],
        },
      },
      recipe: {
        indexName: env("MEILISEARCH_RECIPES_INDEX_NAME"),
        entriesQuery: {
          fields: ["title", "description", "createdAt", "publishedAt"],
          populate: { image: mediaPopulate, url_alias: urlAliasPopulate },
        },
        settings: {
          sortableAttributes: ["createdAt"],
          filterableAttributes: [],
        },
      },
      "help-page": {
        indexName: env("MEILISEARCH_HELP_PAGES_INDEX_NAME"),
        entriesQuery: {
          fields: ["title", "description", "createdAt", "publishedAt"],
          populate: {
            image: mediaPopulate,
            url_alias: urlAliasPopulate,
            parent: { fields: ["documentId"] },
          },
        },
        filterEntry: ({ entry }) => !entry.parent,
        transformEntry: transformHelpPage,
        settings: {
          sortableAttributes: ["createdAt"],
          searchableAttributes: ["title", "description"],
          filterableAttributes: [],
        },
      },
      integration: {
        indexName: env("MEILISEARCH_INTEGRATIONS_INDEX_NAME"),
        entriesQuery: {
          fields: ["name", "description", "publishedAt"],
          populate: {
            logo: mediaPopulate,
            labels: true,
            categories: namePopulate,
            url_alias: urlAliasPopulate,
          },
        },
        settings: {
          sortableAttributes: ["labels.featured"],
          filterableAttributes: ["categories"],
        },
      },
      user: {
        indexName: env("MEILISEARCH_MEMBERS_INDEX_NAME"),
        entriesQuery: {
          fields: [
            "name",
            "image",
            "emailVerified",
            "community_star",
            "createdAt",
            "publishedAt",
          ],
          populate: {
            url_alias: urlAliasPopulate,
            profile: { fields: ["bio"] },
          },
        },
        // `emailVerified` is only selected for this check; transformMember drops it.
        filterEntry: ({ entry }) => isPublicMember(entry),
        transformEntry: transformMember,
        settings: {
          sortableAttributes: ["createdAt", "community_star"],
          filterableAttributes: ["community_star"],
        },
      },
      organization: {
        indexName: env("MEILISEARCH_PARTNERS_INDEX_NAME"),
        entriesQuery: {
          fields: [
            "name",
            "logo",
            "partner",
            "partner_level",
            "createdAt",
            "publishedAt",
          ],
          populate: {
            profile: {
              fields: ["bio"],
              populate: { services: namePopulate, countries: namePopulate },
            },
            url_alias: urlAliasPopulate,
          },
        },
        filterEntry: ({ entry }) => entry.partner,
        transformEntry: ({ entry }) => {
          const rankMap = { Enterprise: 1, Business: 2, Community: 3 };
          const levelRank = rankMap[entry.partner_level] ?? 4;
          const BASE = 10_000_000_000_000;
          const createdAtMs = entry.createdAt
            ? new Date(entry.createdAt).getTime()
            : 0;
          return {
            ...entry,
            partner_level_rank: levelRank * BASE + createdAtMs,
          };
        },
        settings: {
          sortableAttributes: ["createdAt", "partner_level_rank"],
          filterableAttributes: [
            "partner_level",
            "profile.countries.name",
            "profile.services.name",
          ],
        },
      },
      "roadmap-item": {
        indexName: env("MEILISEARCH_ROADMAP_INDEX_NAME"),
        entriesQuery: {
          fields: [
            "slug",
            "public_title",
            "public_description",
            "public_status",
            "timeframe",
            "delivery_quarter",
            "release",
            "squads",
            "tags",
            "canny_url",
            "canny_votes",
            "canny_status",
            "github_links",
            "docs_link",
            "first_published_at",
            "last_synced_at",
            "updatedAt",
            "publishedAt",
          ],
          populate: { url_alias: urlAliasPopulate },
        },
        transformEntry: transformRoadmapItem,
        settings: {
          sortableAttributes: [
            "canny_votes",
            "first_published_at",
            "release_rank",
            "public_title",
          ],
          searchableAttributes: [
            "public_title",
            "public_description",
            "squads",
          ],
          filterableAttributes: ["public_status", "release_key", "squads"],
        },
      },
    },
  },
  webtools: {
    enabled: true,
    config: {
      website_url: env("WEBSITE_URL"),
    },
  },
});
