"use client";

import { useAuthenticate } from "@daveyplate/better-auth-ui";
import { Button, Container } from "@repo/strapi-ui";
import { useSearchParams } from "next/navigation";
import { type FormEvent, type ReactNode, useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  FieldError,
  Hint,
  Label,
  SectionDivider,
  Textarea,
} from "@/features/submit/components/field";
import { SubmitFormShell } from "@/features/submit/components/submit-form-shell";
import { URL_RE } from "@/features/submit/lib/validation";
import {
  COUNTRIES,
  CUSTOMER_TYPES,
  ENTERPRISE_CLIENTS,
  INDUSTRIES,
  INTERESTS,
  type Option,
  ROLES,
  STRAPI_PROJECTS,
} from "../lib/options";
import {
  type ApplicantOrganization,
  submitPartnerApplication,
  usePartnerApplications,
} from "../lib/partner-application";

/** Keyed by HubSpot property name, like the CMS endpoint expects. */
const INITIAL = {
  firstname: "",
  lastname: "",
  jobtitle: "",
  name: "",
  website: "",
  address: "",
  country_list: "",
  country__other_detail: "",
  message: "",
  company_size: "",
  partner_role: [] as string[],
  partner_form_program_interest: [] as string[],
  partner_client_cohorts: [] as string[],
  partner_endclient_industries: [] as string[],
  partner_form_enterprise_check: "",
  prod: "",
  partnerform_current_projects: "",
  reseller_optin: false,
  updates_consent: false,
};

type Fields = typeof INITIAL;
type FieldName = keyof Fields;
type NameOf<Value> = {
  [K in FieldName]: Fields[K] extends Value ? K : never;
}[FieldName];
type Errors = Partial<Record<FieldName | "_form", string>>;

const OPTIONAL: FieldName[] = ["country__other_detail", "company_size"];

const REVIEW_STEPS = [
  {
    title: "Apply",
    body: "Tell us about your company and how you work with Strapi.",
  },
  {
    title: "Review",
    body: "Our partner team reviews every application by hand.",
  },
  {
    title: "Partner portal",
    body: "Once approved, the portal opens for everyone in your organization.",
  },
];

const STATUS_MESSAGES: Record<
  Exclude<ApplicantOrganization["status"], "none">,
  string
> = {
  pending: "This organization's application is in review.",
  approved: "This organization's application was approved.",
  declined:
    "This organization's application wasn't approved. Reply to our partner team if something changed.",
  partner: "This organization is already a Strapi partner.",
};

function validate(fields: Fields): Errors {
  const errors: Errors = {};
  for (const name of Object.keys(fields) as FieldName[]) {
    const value = fields[name];
    const empty = typeof value === "string" ? !value.trim() : !value;
    const none = Array.isArray(value) && value.length === 0;
    if ((empty || none) && !OPTIONAL.includes(name)) {
      errors[name] = none ? "Pick at least one." : "This field is required.";
    }
  }
  if (fields.website.trim() && !URL_RE.test(fields.website.trim())) {
    errors.website = "Must be a valid https:// URL.";
  }
  if (
    fields.partnerform_current_projects.trim() &&
    !/^\d+$/.test(fields.partnerform_current_projects.trim())
  ) {
    errors.partnerform_current_projects = "Must be a number.";
  }
  return errors;
}

function Notice({
  title,
  children,
  action,
}: {
  title: string;
  children: ReactNode;
  action?: { href: string; label: string };
}) {
  return (
    <main>
      <Container>
        <div className="flex min-h-[60vh] flex-col items-center justify-center py-24 text-center">
          <h1 className="mb-3 text-2xl font-bold text-(--color-primary800)">
            {title}
          </h1>
          <p className="mb-8 max-w-md text-sm leading-relaxed text-(--color-neutral600)">
            {children}
          </p>
          {action && <Button href={action.href}>{action.label}</Button>}
        </div>
      </Container>
    </main>
  );
}

const selectClassName =
  "flex h-10 w-full rounded-md border border-(--color-neutral150) bg-white px-3 py-2 text-sm text-(--color-neutral900) shadow-[0_1px_2px_rgba(0,0,0,0.05)] outline-none focus:border-(--color-primary200)";

/**
 * The partner program's application form. The CMS passes the answers on to
 * HubSpot, where the application is reviewed; the portal only opens once
 * it's approved there.
 */
export function PartnerApplicationForm() {
  // Redirects to sign-in (and back here) when there's no session.
  const { user, isPending: userPending } = useAuthenticate();
  const { enabled, organizations, isPending } = usePartnerApplications();
  const requestedSlug = useSearchParams().get("org");

  const [pickedId, setPickedId] = useState<number>();
  // Until the user edits them, these two follow the picked organization.
  const [edits, setEdits] = useState<Partial<Fields>>({});
  const [errors, setErrors] = useState<Errors>({});
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);

  if (userPending || !user || isPending) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center text-(--color-neutral500)">
        Loading…
      </div>
    );
  }

  if (!enabled) {
    return (
      <Notice
        title="Become a Strapi partner"
        action={{
          href: "https://strapi.io/partner-program",
          label: "See the partner program",
        }}
      >
        Applications aren&rsquo;t open here yet. You can apply on strapi.io in
        the meantime.
      </Notice>
    );
  }

  const organization =
    organizations.find(({ id }) => id === pickedId) ??
    organizations.find(({ slug }) => slug === requestedSlug) ??
    organizations.find(({ status }) => status === "none") ??
    organizations[0];

  if (!organization) {
    return (
      <Notice
        title="Create your organization first"
        action={{
          href: "/account/organizations",
          label: "Create an organization",
        }}
      >
        Partners are organizations on the Hub. Create one for your company, or
        ask its owner to apply, then come back to this page.
      </Notice>
    );
  }

  const fields: Fields = {
    ...INITIAL,
    name: organization.name,
    website: organization.website ?? "",
    ...edits,
  };

  const set = <K extends FieldName>(name: K, value: Fields[K]) => {
    setEdits((current) => ({ ...current, [name]: value }));
    setErrors((current) => ({ ...current, [name]: undefined }));
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();

    const invalid = validate(fields);
    const [first] = Object.keys(invalid);
    if (first) {
      setErrors(invalid);
      document.getElementById(first)?.focus();
      return;
    }

    setSubmitting(true);
    setErrors({});
    const error = await submitPartnerApplication(organization.id, fields);
    setSubmitting(false);
    if (error) {
      setErrors({ _form: error });
      return;
    }
    setSuccess(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const text = (
    name: NameOf<string>,
    label: string,
    props: { type?: string; autoComplete?: string; hint?: string } = {},
  ) => (
    <div className="mb-5">
      <Label htmlFor={name} required={!OPTIONAL.includes(name)}>
        {label}
      </Label>
      <Input
        id={name}
        type={props.type}
        autoComplete={props.autoComplete}
        value={fields[name]}
        onChange={(event) => set(name, event.target.value)}
        className={errors[name] ? "border-red-400" : ""}
      />
      <FieldError message={errors[name]} />
      {props.hint && <Hint>{props.hint}</Hint>}
    </div>
  );

  const select = (name: NameOf<string>, label: string, options: Option[]) => (
    <div className="mb-5">
      <Label htmlFor={name} required>
        {label}
      </Label>
      <select
        id={name}
        className={selectClassName}
        value={fields[name]}
        onChange={(event) => set(name, event.target.value)}
      >
        <option value="" disabled>
          Please select
        </option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <FieldError message={errors[name]} />
    </div>
  );

  const multi = (name: NameOf<string[]>, label: string, options: Option[]) => (
    <fieldset id={name} tabIndex={-1} className="mb-5 outline-none">
      <legend className="mb-1.5 text-sm font-medium text-(--color-neutral800)">
        {label}
        <span className="ml-0.5 text-(--color-primary600)" aria-hidden>
          *
        </span>
      </legend>
      <div className="space-y-2">
        {options.map((option) => (
          <label
            key={option.value}
            htmlFor={`${name}-${option.value}`}
            className="flex cursor-pointer items-center gap-3 text-sm text-(--color-neutral700)"
          >
            <Checkbox
              id={`${name}-${option.value}`}
              checked={fields[name].includes(option.value)}
              onCheckedChange={(checked) =>
                set(
                  name,
                  checked === true
                    ? [...fields[name], option.value]
                    : fields[name].filter((value) => value !== option.value),
                )
              }
            />
            {option.label}
          </label>
        ))}
      </div>
      <FieldError message={errors[name]} />
    </fieldset>
  );

  const consent = (name: NameOf<boolean>, label: ReactNode) => (
    <div className="mb-5">
      <label htmlFor={name} className="flex cursor-pointer items-start gap-3">
        <Checkbox
          id={name}
          checked={fields[name]}
          onCheckedChange={(checked) => set(name, checked === true)}
          className={errors[name] ? "border-red-400" : ""}
        />
        <span className="text-sm leading-relaxed text-(--color-neutral700)">
          {label}
        </span>
      </label>
      <FieldError message={errors[name]} />
    </div>
  );

  const canApply = organization.status === "none";

  return (
    <SubmitFormShell
      title="Become a Strapi partner"
      subtitle="Apply to join the Strapi partner program as a solutions partner or reseller."
      reviewSteps={REVIEW_STEPS}
      contentType="partner application"
      success={success}
      submitting={submitting || !canApply}
      submitLabel="Send application"
      formError={errors._form}
      onSubmit={handleSubmit}
    >
      <div className="mb-5">
        <Label htmlFor="organization" required>
          Organization
        </Label>
        <select
          id="organization"
          className={selectClassName}
          value={organization.id}
          onChange={(event) => setPickedId(Number(event.target.value))}
        >
          {organizations.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
        <Hint>
          {organization.status === "none"
            ? "The organization that gets access to the partner portal."
            : STATUS_MESSAGES[organization.status]}
        </Hint>
      </div>

      {canApply && (
        <>
          <SectionDivider label="You" />
          {text("firstname", "First name", { autoComplete: "given-name" })}
          {text("lastname", "Last name", { autoComplete: "family-name" })}
          {text("jobtitle", "Job title", {
            autoComplete: "organization-title",
          })}
          <p className="mb-5 text-xs text-(--color-neutral600)">
            We&rsquo;ll contact you at {user.email}. Use an account with your
            company email address, so we can match it to your company.
          </p>

          <SectionDivider label="Your company" />
          {text("name", "Company name", { autoComplete: "organization" })}
          {text("website", "Company website", { type: "url" })}
          {text("address", "Company address", {
            autoComplete: "street-address",
          })}
          {select("country_list", "Country", COUNTRIES)}
          {fields.country_list === "Other" &&
            text("country__other_detail", "Which country?")}
          <div className="mb-5">
            <Label htmlFor="message" required>
              Do you have offices in other countries? If yes, list them here
            </Label>
            <Textarea
              id="message"
              value={fields.message}
              onChange={(value) => set("message", value)}
              rows={2}
              hasError={!!errors.message}
            />
            <FieldError message={errors.message} />
          </div>
          {text("company_size", "Company size")}
          {multi("partner_role", "What role(s) does your company play?", ROLES)}

          <SectionDivider label="Working with Strapi" />
          {multi(
            "partner_form_program_interest",
            "What is your main interest in joining the Strapi Partner Program?",
            INTERESTS,
          )}
          {multi(
            "partner_client_cohorts",
            "What customer types do you work with?",
            CUSTOMER_TYPES,
          )}
          {multi(
            "partner_endclient_industries",
            "What industries do you most often serve?",
            INDUSTRIES,
          )}
          {select(
            "partner_form_enterprise_check",
            "Do you anticipate recommending or implementing Strapi for enterprise-level clients?",
            ENTERPRISE_CLIENTS,
          )}
          {select(
            "prod",
            "Have you delivered projects using Strapi?",
            STRAPI_PROJECTS,
          )}
          {text(
            "partnerform_current_projects",
            "How many active Strapi projects do you/your team manage?",
            { type: "number" },
          )}

          <SectionDivider label="Terms" />
          {consent(
            "reseller_optin",
            <>
              I accept the terms of Strapi&rsquo;s{" "}
              <a
                href="https://strapi.io/strapi-reseller-agreement"
                target="_blank"
                rel="noopener"
                className="underline underline-offset-2 hover:text-(--color-primary600)"
              >
                Reseller Agreement
              </a>
            </>,
          )}
          {/* These texts are sent to HubSpot as the consent given — keep in
              sync with apps/cms/src/lib/partner-application/rules.ts. */}
          {consent(
            "updates_consent",
            "I agree to receive product and company updates by email",
          )}
          <p className="mb-6 text-xs leading-relaxed text-(--color-neutral600)">
            By clicking submit below, you consent to allow Strapi to store and
            process the personal information submitted above to provide you the
            content requested. You may unsubscribe from updates at any time. See
            our{" "}
            <a
              href="https://strapi.io/privacy"
              target="_blank"
              rel="noopener"
              className="underline underline-offset-2"
            >
              Privacy Policy
            </a>
            .
          </p>
        </>
      )}
    </SubmitFormShell>
  );
}
