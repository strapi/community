import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildSubmission, matchCompany, organizationChanges } from "./rules.ts";

const answers = {
  firstname: "Ada",
  lastname: "Lovelace",
  jobtitle: "CTO",
  name: "Example Agency",
  website: "https://agency.example",
  address: "1 Main Street",
  country_list: "france",
  message: "No",
  partner_role: ["solutions_agency", "embedded"],
  partner_form_program_interest: ["comarketing"],
  partner_client_cohorts: ["smb"],
  partner_endclient_industries: ["technology"],
  partner_form_enterprise_check: "true",
  prod: "Yes",
  partnerform_current_projects: "3",
  reseller_optin: true,
  updates_consent: true,
};
const build = (overrides: Record<string, unknown> = {}) =>
  buildSubmission({
    answers: { ...answers, ...overrides },
    email: "ada@agency.example",
    pageUri: "https://hub.example/submit/partner",
  });

describe("buildSubmission", () => {
  it("maps the answers to HubSpot's fields", () => {
    const result = build();
    assert.ok("payload" in result);
    const value = (name: string) =>
      result.payload.fields.find((field) => field.name === name);
    assert.deepEqual(value("partner_role"), {
      objectTypeId: "0-2",
      name: "partner_role",
      value: "solutions_agency;embedded",
    });
    assert.equal(value("request_type_ops")?.value, "Partner application");
    assert.equal(value("email")?.value, "ada@agency.example");
    assert.equal(value("company_size"), undefined);
  });

  it("ignores an email or unknown field sent by the browser", () => {
    const result = build({
      email: "x@partner.example",
      partner_level: "Enterprise",
    });
    assert.ok("payload" in result);
    const names = result.payload.fields.map((field) => field.name);
    assert.ok(!names.includes("partner_level"));
    assert.deepEqual(
      result.payload.fields
        .filter((field) => field.name === "email")
        .map((f) => f.value),
      ["ada@agency.example"],
    );
  });

  it("rejects missing answers, bad values and missing consent", () => {
    for (const overrides of [
      { firstname: " " },
      { partner_role: [] },
      { partner_role: "embedded" },
      { website: "agency.example" },
      { partnerform_current_projects: "many" },
      { reseller_optin: "true" },
      { updates_consent: false },
      { address: "a".repeat(2001) },
    ]) {
      assert.ok("errors" in build(overrides), JSON.stringify(overrides));
    }
  });
});

describe("matchCompany", () => {
  const own = { id: "1", domain: "agency.example" };
  const client = { id: "2", domain: "client.example" };

  it("picks the company on the applicant's email domain", () => {
    assert.equal(matchCompany("ada@agency.example", [client, own]), own);
    assert.equal(matchCompany("ada@eu.agency.example", [own]), own);
  });

  it("matches nothing for another company, a lookalike or a duplicate", () => {
    assert.equal(matchCompany("ada@agency.example", [client]), undefined);
    assert.equal(matchCompany("ada@notagency.example", [own]), undefined);
    assert.equal(matchCompany("ada@gmail.com", [own, { id: "3" }]), undefined);
    assert.equal(
      matchCompany("ada@agency.example", [own, { ...own, id: "4" }]),
      undefined,
    );
  });
});

describe("organizationChanges", () => {
  const pending = { partner_application_status: "pending" } as const;

  it("doesn't grant access on the level HubSpot sets when someone applies", () => {
    assert.equal(
      organizationChanges(pending, { id: "1", partner_level: "Registered" }),
      null,
    );
    assert.equal(
      organizationChanges(pending, { id: "1", partner_level: "Enterprise" }),
      null,
    );
  });

  it("grants access and the level on approval", () => {
    assert.deepEqual(
      organizationChanges(pending, {
        id: "1",
        partner_level: "Registered",
        partner_application_status: "approved",
      }),
      {
        partner: true,
        partner_level: null,
        partner_application_status: "approved",
      },
    );
  });

  it("keeps the level in step and does nothing when it already is", () => {
    const partner = {
      partner: true,
      partner_level: "Community",
      partner_application_status: "approved",
    } as const;
    const company = { id: "1", partner_application_status: "approved" };
    assert.equal(
      organizationChanges(partner, { ...company, partner_level: "Business" })
        ?.partner_level,
      "Business",
    );
    assert.equal(
      organizationChanges(partner, { ...company, partner_level: "Community" }),
      null,
    );
    // A level the Hub doesn't know leaves the current one alone.
    assert.equal(
      organizationChanges(partner, { ...company, partner_level: "Platinum" }),
      null,
    );
  });

  it("removes access when declined or inactive", () => {
    const partner = { partner: true, partner_level: "Business" } as const;
    for (const company of [
      { id: "1", partner_application_status: "declined" },
      {
        id: "1",
        partner_application_status: "approved",
        partner_level: "Inactive",
      },
    ]) {
      assert.deepEqual(organizationChanges(partner, company), {
        partner: false,
        partner_level: null,
        partner_application_status: "declined",
      });
    }
  });
});
