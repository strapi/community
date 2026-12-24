import type { Core } from "@strapi/strapi";
import {
  findCompanyIds,
  isPartnerSyncConfigured,
  readCompanies,
} from "./hubspot";
import {
  type HubspotCompany,
  matchCompany,
  organizationChanges,
} from "./rules";

const UID = "plugin::better-auth.organization" as const;

let running = false;

/**
 * HubSpot → Hub partner sync, one way:
 *
 *   1. Link    — match each pending application to the applicant's HubSpot
 *                company and store its id on the organization.
 *   2. Update  — bring `partner` and `partner_level` in line with every
 *                linked company (see `organizationChanges`).
 *
 * An organization without a linked company or a pending application is never
 * touched, so partners flagged by hand stay as they are. Setting
 * `hubspot_company_id` by hand opts one in.
 */
export async function runPartnerSync(strapi: Core.Strapi) {
  const organizations = await strapi.documents(UID).findMany({
    filters: {
      $or: [
        { hubspot_company_id: { $notNull: true } },
        { partner_application_status: "pending" },
      ],
    },
    fields: [
      "name",
      "partner",
      "partner_level",
      "partner_application_status",
      "partner_application_email",
      "hubspot_company_id",
    ],
    limit: 1000,
  });

  const linkedIds = new Set(
    organizations.map((o) => o.hubspot_company_id).filter(Boolean),
  );

  for (const organization of organizations) {
    const email = organization.partner_application_email;
    if (organization.hubspot_company_id || !email) continue;

    let company: HubspotCompany | undefined;
    try {
      const candidates = await readCompanies(await findCompanyIds(email));
      company = matchCompany(email, [...candidates.values()]);
    } catch (error) {
      // One application that can't be looked up mustn't hold up the rest.
      strapi.log.error(
        `[partner-sync] lookup for organization ${organization.documentId} failed: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      continue;
    }

    // One organization per company: anyone at a partner could otherwise get
    // a second organization approved on the strength of the first.
    if (!company || linkedIds.has(company.id)) {
      strapi.log.warn(
        `[partner-sync] organization ${organization.documentId} needs its hubspot_company_id set by hand: ${
          company
            ? `company ${company.id} is linked to another organization`
            : "no single HubSpot company matches the applicant's email domain"
        }`,
      );
      continue;
    }

    await strapi.documents(UID).update({
      documentId: organization.documentId,
      data: { hubspot_company_id: company.id },
    });
    organization.hubspot_company_id = company.id;
    linkedIds.add(company.id);
  }

  const companies = await readCompanies([...linkedIds]);

  for (const organization of organizations) {
    if (!organization.hubspot_company_id) continue;
    const company = companies.get(organization.hubspot_company_id);
    if (!company) {
      strapi.log.warn(
        `[partner-sync] HubSpot company ${organization.hubspot_company_id} not found, organization ${organization.documentId} left as is`,
      );
      continue;
    }

    const changes = organizationChanges(organization, company);
    if (!changes) continue;
    await strapi.documents(UID).update({
      documentId: organization.documentId,
      data: changes,
    });
    strapi.log.info(
      `[partner-sync] organization ${organization.documentId}: partner=${changes.partner}, level=${changes.partner_level ?? "Registered"}`,
    );
  }
}

export function registerPartnerSync(strapi: Core.Strapi) {
  if (!isPartnerSyncConfigured()) {
    strapi.log.info(
      "[partner-sync] HUBSPOT_SERVICE_KEY not set — partner sync disabled.",
    );
    return;
  }

  strapi.cron.add({
    partnerSync: {
      task: async () => {
        if (running) return;
        running = true;
        try {
          await runPartnerSync(strapi);
        } catch (error) {
          strapi.log.error(
            `[partner-sync] failed: ${error instanceof Error ? error.message : String(error)}`,
          );
        } finally {
          running = false;
        }
      },
      options: { rule: "*/15 * * * *" },
    },
  });
}
