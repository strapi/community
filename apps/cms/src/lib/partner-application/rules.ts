/**
 * Pure rules behind the partner application form and the HubSpot → Hub
 * partner sync: no Strapi, no network, so they can be unit tested.
 */

const CONTACT = "0-1";
const COMPANY = "0-2";

type FormField = {
  name: string;
  objectTypeId: typeof CONTACT | typeof COMPANY;
  label: string;
  /** `multi` answers arrive as an array, `consent` must be `true`. */
  type: "text" | "multi" | "number" | "consent";
  optional?: true;
};

/**
 * The questions of HubSpot's partner application form, by their HubSpot
 * property name. HubSpot itself checks that the picked options exist; the
 * options shown are in
 * apps/web/src/features/partner-application/lib/options.ts.
 */
export const FORM_FIELDS: FormField[] = [
  {
    name: "firstname",
    objectTypeId: CONTACT,
    label: "First name",
    type: "text",
  },
  { name: "lastname", objectTypeId: CONTACT, label: "Last name", type: "text" },
  { name: "jobtitle", objectTypeId: CONTACT, label: "Job title", type: "text" },
  { name: "name", objectTypeId: COMPANY, label: "Company name", type: "text" },
  {
    name: "website",
    objectTypeId: COMPANY,
    label: "Company website",
    type: "text",
  },
  {
    name: "address",
    objectTypeId: COMPANY,
    label: "Company address",
    type: "text",
  },
  {
    name: "country_list",
    objectTypeId: COMPANY,
    label: "Country",
    type: "text",
  },
  {
    name: "country__other_detail",
    objectTypeId: COMPANY,
    label: "Other country",
    type: "text",
    optional: true,
  },
  {
    name: "message",
    objectTypeId: CONTACT,
    label: "Offices in other countries",
    type: "text",
  },
  {
    name: "partner_role",
    objectTypeId: COMPANY,
    label: "Company role",
    type: "multi",
  },
  {
    name: "partner_form_program_interest",
    objectTypeId: CONTACT,
    label: "Main interest",
    type: "multi",
  },
  {
    name: "partner_client_cohorts",
    objectTypeId: CONTACT,
    label: "Customer types",
    type: "multi",
  },
  {
    name: "partner_endclient_industries",
    objectTypeId: CONTACT,
    label: "Industries",
    type: "multi",
  },
  {
    name: "partner_form_enterprise_check",
    objectTypeId: CONTACT,
    label: "Enterprise clients",
    type: "text",
  },
  {
    name: "prod",
    objectTypeId: CONTACT,
    label: "Projects delivered with Strapi",
    type: "text",
  },
  {
    name: "partnerform_current_projects",
    objectTypeId: CONTACT,
    label: "Active Strapi projects",
    type: "number",
  },
  {
    name: "company_size",
    objectTypeId: CONTACT,
    label: "Company size",
    type: "text",
    optional: true,
  },
  {
    name: "reseller_optin",
    objectTypeId: COMPANY,
    label: "Reseller Agreement",
    type: "consent",
  },
];

const MAX_ANSWER_LENGTH = 2000;

/** HubSpot's subscription type for product and company updates by email. */
const UPDATES_SUBSCRIPTION_ID = 7985732;

/** The consent texts of the HubSpot form; the web form shows the same ones. */
const PROCESSING_CONSENT_TEXT =
  "By clicking submit below, you consent to allow Strapi to store and process the personal information submitted above to provide you the content requested.";
const UPDATES_CONSENT_TEXT =
  "I agree to receive product and company updates by email";

export type FormPayload = {
  fields: { objectTypeId: string; name: string; value: string }[];
  context: { pageUri: string; pageName: string };
  legalConsentOptions: {
    consent: {
      consentToProcess: boolean;
      text: string;
      communications: {
        value: boolean;
        subscriptionTypeId: number;
        text: string;
      }[];
    };
  };
};

function toValue(field: FormField, answer: unknown): string {
  if (field.type === "consent") return answer === true ? "true" : "";
  if (field.type === "multi") {
    if (!Array.isArray(answer)) return "";
    // `;` separates options, so an answer can't smuggle in another one.
    return answer
      .filter((option) => typeof option === "string" && !option.includes(";"))
      .join(";");
  }
  if (typeof answer !== "string" && typeof answer !== "number") return "";
  return String(answer).trim();
}

export function buildSubmission({
  answers,
  email,
  pageUri,
}: {
  answers: Record<string, unknown>;
  email: string;
  pageUri: string;
}): { errors: string[] } | { payload: FormPayload } {
  const errors: string[] = [];
  const fields: FormPayload["fields"] = [
    { objectTypeId: CONTACT, name: "email", value: email },
    // Tells HubSpot's partner workflow apart from the sales form's.
    {
      objectTypeId: CONTACT,
      name: "request_type_ops",
      value: "Partner application",
    },
  ];

  for (const field of FORM_FIELDS) {
    const value = toValue(field, answers[field.name]);
    if (!value) {
      if (!field.optional) errors.push(`${field.label} is required.`);
      continue;
    }
    if (value.length > MAX_ANSWER_LENGTH) {
      errors.push(`${field.label} is too long.`);
    } else if (field.type === "number" && !/^\d+$/.test(value)) {
      errors.push(`${field.label} must be a number.`);
    } else if (field.name === "website" && !/^https?:\/\/\S+$/i.test(value)) {
      errors.push(`${field.label} must be a valid URL.`);
    }
    fields.push({ objectTypeId: field.objectTypeId, name: field.name, value });
  }

  if (answers.updates_consent !== true) {
    errors.push("Agreeing to receive updates by email is required.");
  }
  if (errors.length > 0) return { errors };

  return {
    payload: {
      fields,
      context: { pageUri, pageName: "Become a Strapi partner" },
      legalConsentOptions: {
        consent: {
          consentToProcess: true,
          text: PROCESSING_CONSENT_TEXT,
          communications: [
            {
              value: true,
              subscriptionTypeId: UPDATES_SUBSCRIPTION_ID,
              text: UPDATES_CONSENT_TEXT,
            },
          ],
        },
      },
    },
  };
}

/** The HubSpot company properties the sync reads. */
export const COMPANY_PROPERTIES = [
  "domain",
  "partner_level",
  "partner_application_status",
] as const;

export type HubspotCompany = {
  id: string;
  domain?: string | null;
  partner_level?: string | null;
  /** Set by the Partner Manager: `approved` or `declined`. Empty means undecided. */
  partner_application_status?: string | null;
};

export type SyncedOrganization = {
  partner?: boolean | null;
  partner_level?: "Community" | "Business" | "Enterprise" | null;
  partner_application_status?: "pending" | "approved" | "declined" | null;
};

/**
 * The applicant's own company: the one whose domain is their (verified)
 * email's. A contact can be linked to other companies, such as a client
 * that already is a partner, and those must never grant access.
 */
export function matchCompany(
  email: string,
  companies: HubspotCompany[],
): HubspotCompany | undefined {
  const emailDomain = email.split("@").pop()?.toLowerCase();
  if (!emailDomain) return undefined;
  const matches = companies.filter((company) => {
    const domain = company.domain?.toLowerCase().replace(/^www\./, "");
    return (
      !!domain && (emailDomain === domain || emailDomain.endsWith(`.${domain}`))
    );
  });
  return matches.length === 1 ? matches[0] : undefined;
}

/** HubSpot level → the Hub's, where an empty level means "Registered". */
function toHubLevel(
  level: string | null | undefined,
  current: SyncedOrganization["partner_level"],
): SyncedOrganization["partner_level"] {
  if (!level || level === "Registered") return null;
  if (level === "Community" || level === "Business" || level === "Enterprise") {
    return level;
  }
  return current ?? null;
}

/**
 * What to change on an organization to match its HubSpot company, or `null`
 * when nothing does. Only an explicit approval grants access. HubSpot sets
 * the level "Registered" as soon as someone applies, so a level alone
 * never does.
 */
export function organizationChanges(
  organization: SyncedOrganization,
  company: HubspotCompany,
): SyncedOrganization | null {
  const status = company.partner_application_status?.toLowerCase();

  let next: SyncedOrganization;
  if (status === "declined" || company.partner_level === "Inactive") {
    next = {
      partner: false,
      partner_level: null,
      partner_application_status: "declined",
    };
  } else if (status === "approved" || organization.partner) {
    // A partner without a decision in HubSpot only gets its level updated.
    next = {
      partner: true,
      partner_level: toHubLevel(
        company.partner_level,
        organization.partner_level,
      ),
      partner_application_status: "approved",
    };
  } else {
    return null;
  }

  const changed =
    Boolean(organization.partner) !== next.partner ||
    (organization.partner_level ?? null) !== next.partner_level ||
    organization.partner_application_status !== next.partner_application_status;
  return changed ? next : null;
}
