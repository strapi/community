import {
  COMPANY_PROPERTIES,
  type FormPayload,
  type HubspotCompany,
} from "./rules";

/**
 * Minimal HubSpot client: submits the partner form and reads companies back.
 * It never writes to the CRM.
 *
 * Env:
 *   HUBSPOT_PORTAL_ID        — account id. Not a secret.
 *   HUBSPOT_PARTNER_FORM_ID  — the partner form's id. Not a secret. Without
 *                              these two the Hub's form stays hidden.
 *   HUBSPOT_SERVICE_KEY      — service key with only `crm.objects.contacts.read`
 *                              and `crm.objects.companies.read`. Submitting the
 *                              form doesn't need it, the sync does.
 *   HUBSPOT_FORMS_BASE_URL, HUBSPOT_API_BASE_URL — optional overrides
 *                              (local fake API).
 */

const MAX_RETRIES = 3;
const BATCH_SIZE = 100;

export function isPartnerFormConfigured(): boolean {
  return Boolean(
    process.env.HUBSPOT_PORTAL_ID && process.env.HUBSPOT_PARTNER_FORM_ID,
  );
}

export function isPartnerSyncConfigured(): boolean {
  return Boolean(process.env.HUBSPOT_SERVICE_KEY);
}

type HubspotResponse = {
  /** On an object read with `associations`. */
  associations?: { companies?: { results?: { id: string }[] } };
  /** On a batch read. */
  results?: { id: string; properties: Omit<HubspotCompany, "id"> }[];
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function submitPartnerForm(payload: FormPayload): Promise<void> {
  const base = process.env.HUBSPOT_FORMS_BASE_URL || "https://api.hsforms.com";
  const res = await fetch(
    `${base}/submissions/v3/integration/submit/${process.env.HUBSPOT_PORTAL_ID}/${process.env.HUBSPOT_PARTNER_FORM_ID}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15_000),
    },
  );
  if (res.ok) return;

  // Only the error types: the messages can repeat the applicant's answers.
  const body: { errors?: { errorType?: string }[] } | null = await res
    .json()
    .catch(() => null);
  const types = (body?.errors ?? [])
    .map((error) => error.errorType)
    .filter(Boolean)
    .join(", ");
  throw new Error(`HubSpot returned ${res.status}${types && `: ${types}`}`);
}

/** Throws on anything but success or, with `allowMissing`, a 404 (`null`). */
async function request(
  path: string,
  { body, allowMissing }: { body?: unknown; allowMissing?: boolean } = {},
): Promise<HubspotResponse | null> {
  const base = process.env.HUBSPOT_API_BASE_URL || "https://api.hubapi.com";

  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`${base}${path}`, {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: `Bearer ${process.env.HUBSPOT_SERVICE_KEY}`,
        "Content-Type": "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(30_000),
    });

    if (res.status === 429 && attempt < MAX_RETRIES) {
      await sleep((Number(res.headers.get("retry-after")) || 10) * 1000);
      continue;
    }
    if (res.status === 404 && allowMissing) return null;
    if (!res.ok) throw new Error(`HubSpot returned ${res.status}`);
    return res.json();
  }
}

/** IDs of every company the contact with this email is associated with. */
export async function findCompanyIds(email: string): Promise<string[]> {
  const contact = await request(
    `/crm/v3/objects/contacts/${encodeURIComponent(email)}?idProperty=email&associations=companies`,
    { allowMissing: true },
  );
  const results = contact?.associations?.companies?.results ?? [];
  // A company is listed once per association label.
  return [...new Set(results.map(({ id }) => String(id)))];
}

/** Companies that no longer exist are left out of the result. */
export async function readCompanies(
  ids: string[],
): Promise<Map<string, HubspotCompany>> {
  const companies = new Map<string, HubspotCompany>();
  for (let i = 0; i < ids.length; i += BATCH_SIZE) {
    const data = await request("/crm/v3/objects/companies/batch/read", {
      body: {
        properties: COMPANY_PROPERTIES,
        inputs: ids.slice(i, i + BATCH_SIZE).map((id) => ({ id })),
      },
    });
    for (const { id, properties } of data?.results ?? []) {
      companies.set(String(id), { ...properties, id: String(id) });
    }
  }
  return companies;
}
