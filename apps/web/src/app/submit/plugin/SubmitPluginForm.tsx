"use client";

import { useAuthenticate } from "@daveyplate/better-auth-ui";
import Link from "next/link";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { CategorySelect } from "@/features/submit/components/category-select";
import {
  FieldError,
  Hint,
  Label,
  SectionDivider,
  Textarea,
} from "@/features/submit/components/field";
import { ImageUpload } from "@/features/submit/components/image-upload";
import { OwnerSelect } from "@/features/submit/components/owner-select";
import { ReadmeField } from "@/features/submit/components/readme-field";
import { SubmitFormShell } from "@/features/submit/components/submit-form-shell";
import { useSubmitForm } from "@/features/submit/hooks/use-submit-form";
import {
  DESCRIPTION_MAX_LENGTH,
  isPackageType,
  PACKAGE_TYPES,
  type PackageType,
  URL_RE,
} from "@/features/submit/lib/validation";
import type {
  FieldErrors,
  RepositoryFormFields,
} from "@/features/submit/types";
import { cn } from "@/lib/utils";

interface PluginFormFields extends RepositoryFormFields {
  plugin_name: string;
  package_type: PackageType | "";
  package_location: string;
}

const INITIAL: PluginFormFields = {
  plugin_name: "",
  package_type: "",
  package_location: "",
  repository_url: "",
  description: "",
  logo_file: null,
  categories_list: [],
  readme: "",
  readme_auto_sync: true,
  submission_notes: "",
  agreed: false,
  owner_type: "plugin::better-auth.user",
  owner_id: null,
};

function validate(f: PluginFormFields): FieldErrors<PluginFormFields> {
  const e: FieldErrors<PluginFormFields> = {};
  if (!f.package_type) e.package_type = "Select a package type.";
  if (!f.plugin_name.trim()) e.plugin_name = "Package name is required.";
  if (!f.description.trim()) e.description = "Description is required.";
  else if (f.description.trim().length > DESCRIPTION_MAX_LENGTH)
    e.description = `Description must be ${DESCRIPTION_MAX_LENGTH} characters or fewer.`;
  if (!f.package_location.trim())
    e.package_location = "Registry URL is required.";
  else if (!URL_RE.test(f.package_location.trim()))
    e.package_location = "Must be a valid https:// URL.";
  if (!f.repository_url.trim())
    e.repository_url = "Repository URL is required.";
  else if (!URL_RE.test(f.repository_url.trim()))
    e.repository_url = "Must be a valid https:// URL.";
  if (!f.agreed) e.agreed = "You must agree to the terms to continue.";
  if (f.owner_type === "plugin::better-auth.organization" && !f.owner_id)
    e.owner_id = "Select an organization to submit as.";
  return e;
}

function buildFormData(
  fields: PluginFormFields,
  recaptchaToken: string,
): FormData {
  const form = new FormData();
  form.append("plugin_name", fields.plugin_name.trim());
  form.append("package_type", fields.package_type);
  form.append("package_location", fields.package_location.trim());
  form.append("repository_url", fields.repository_url.trim());
  form.append("description", fields.description.trim());
  form.append("readme", fields.readme.trim());
  form.append("readme_auto_sync", String(fields.readme_auto_sync));
  form.append("submission_notes", fields.submission_notes.trim());
  form.append("categories_list", JSON.stringify(fields.categories_list));
  form.append("submitter_agreed_to_terms", "true");
  form.append("recaptcha_token", recaptchaToken);
  form.append("owner_type", fields.owner_type);
  if (fields.owner_id !== null)
    form.append("owner_id", String(fields.owner_id));
  if (fields.logo_file)
    form.append("logo_file", fields.logo_file, fields.logo_file.name);
  return form;
}

const REVIEW_STEPS = [
  {
    title: "Business review",
    body: "We check your repo is public, MIT-licensed, has a README, and lists Strapi as a peer dependency.",
  },
  {
    title: "Security review",
    body: "We scan dependencies for known vulnerabilities and flag security concerns before listing.",
  },
];

export function SubmitPluginForm({
  initialCategories,
}: {
  initialCategories: string[];
}) {
  // Submitting requires an account — redirects to sign-in (with a
  // `redirectTo` back here) when there's no session, same as the
  // /account settings pages. Defaults to the submitter as owner, but they
  // can submit on behalf of an organization they administer instead (see
  // the "Submit as" field below) — enforced server-side, not just here.
  const { user, isPending } = useAuthenticate();

  const {
    fields,
    errors,
    submitting,
    success,
    set,
    addCategory,
    removeCategory,
    handleSubmit,
  } = useSubmitForm({
    initial: INITIAL,
    validate,
    apiEndpoint: "/api/submit-plugin",
    submissionKind: "packages",
    recaptchaAction: "submit_plugin",
    buildFormData,
  });

  if (isPending || !user) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center text-(--color-neutral500)">
        Loading…
      </div>
    );
  }

  return (
    <SubmitFormShell
      title="Submit a Package"
      subtitle={
        <>
          Share your Strapi plugin, provider, SDK, or tool with the community.
          All submissions go through a business and security review before being
          listed in the marketplace. We&rsquo;ll reach out if we need more
          information.{" "}
          <Link
            href="/community"
            className="underline underline-offset-2 hover:text-(--color-primary600)"
          >
            Community Guidelines
          </Link>
        </>
      }
      reviewSteps={REVIEW_STEPS}
      contentType="package"
      success={success}
      submitting={submitting}
      submitLabel="Submit Package"
      formError={errors._form}
      onSubmit={handleSubmit}
    >
      <div className="mb-5">
        <Label htmlFor="owner_id" required>
          Submit as
        </Label>
        <OwnerSelect
          value={{ type: fields.owner_type, id: fields.owner_id }}
          onChange={(owner) => {
            set("owner_type", owner.type);
            set("owner_id", owner.id);
          }}
          personalLabel={user?.name || user?.email || "You"}
        />
        <FieldError message={errors.owner_id} />
        <Hint>
          Choose whether this package belongs to your personal account or to one
          of the organizations you administer.
        </Hint>
      </div>

      <div className="mb-5">
        <Label htmlFor="package_type" required>
          Package Type
        </Label>
        <select
          id="package_type"
          className={cn(
            "flex h-10 w-full rounded-md border border-(--color-neutral150) bg-white px-3 py-2 text-sm text-(--color-neutral900) shadow-[0_1px_2px_rgba(0,0,0,0.05)] outline-none focus:border-(--color-primary200)",
            !fields.package_type && "text-(--color-neutral600)",
            errors.package_type && "border-red-400",
          )}
          value={fields.package_type}
          onChange={(e) =>
            set(
              "package_type",
              isPackageType(e.target.value) ? e.target.value : "",
            )
          }
        >
          <option value="" disabled>
            Select a type…
          </option>
          {PACKAGE_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
        <FieldError message={errors.package_type} />
      </div>

      <div className="mb-5">
        <Label htmlFor="plugin_name" required>
          Package Name
        </Label>
        <Input
          id="plugin_name"
          value={fields.plugin_name}
          onChange={(e) => set("plugin_name", e.target.value)}
          placeholder="e.g. Strapi Plugin SEO"
          className={errors.plugin_name ? "border-red-400" : ""}
          autoComplete="off"
        />
        <FieldError message={errors.plugin_name} />
      </div>

      <div className="mb-5">
        <div className="flex items-center justify-between">
          <Label htmlFor="description" required>
            Package Description
          </Label>
          <span
            className={cn(
              "text-xs text-(--color-neutral600)",
              fields.description.length > DESCRIPTION_MAX_LENGTH &&
                "text-red-600",
            )}
          >
            {fields.description.length}/{DESCRIPTION_MAX_LENGTH}
          </span>
        </div>
        <Textarea
          id="description"
          value={fields.description}
          onChange={(v) => set("description", v)}
          placeholder="Tell us about your package — what it does and why it's useful."
          rows={4}
          hasError={!!errors.description}
        />
        <FieldError message={errors.description} />
      </div>

      <div className="mb-5">
        <Label htmlFor="package_location" required>
          Registry URL
        </Label>
        <Input
          id="package_location"
          type="url"
          value={fields.package_location}
          onChange={(e) => set("package_location", e.target.value)}
          placeholder="https://www.npmjs.com/package/your-plugin"
          className={errors.package_location ? "border-red-400" : ""}
          autoComplete="off"
        />
        <FieldError message={errors.package_location} />
        <Hint>
          Full URL to your published package on npm, Packagist, PyPI, RubyGems,
          or NuGet.
        </Hint>
      </div>

      <ReadmeField
        className="mb-5"
        source="package registry"
        readme={fields.readme}
        autoSync={fields.readme_auto_sync}
        onReadmeChange={(v) => set("readme", v)}
        onAutoSyncChange={(v) => set("readme_auto_sync", v)}
        placeholder="Paste your package's README or any additional documentation here."
      />

      <div className="mb-5">
        <Label htmlFor="repository_url" required>
          Repository URL
        </Label>
        <Input
          id="repository_url"
          type="url"
          value={fields.repository_url}
          onChange={(e) => set("repository_url", e.target.value)}
          placeholder="https://github.com/org/repo or https://gitlab.com/org/repo"
          className={errors.repository_url ? "border-red-400" : ""}
        />
        <FieldError message={errors.repository_url} />
        <Hint>GitHub, GitLab, Bitbucket, or any public repository URL.</Hint>
      </div>

      <div className="mb-5">
        <Label htmlFor="logo_file">Package Logo / Icon</Label>
        <ImageUpload
          file={fields.logo_file}
          onChange={(f) => set("logo_file", f)}
          hasError={!!errors.logo_file}
        />
        <FieldError message={errors.logo_file as string} />
      </div>

      <div className="mb-5">
        <Label htmlFor="category_select">Categories</Label>
        <CategorySelect
          allCategories={initialCategories}
          selected={fields.categories_list}
          onAdd={addCategory}
          onRemove={removeCategory}
        />
      </div>

      <div className="mb-5">
        <Label htmlFor="submission_notes">Notes for Reviewers</Label>
        <Textarea
          id="submission_notes"
          value={fields.submission_notes}
          onChange={(v) => set("submission_notes", v)}
          placeholder="Anything you'd like the review team to know."
          rows={3}
        />
      </div>

      <SectionDivider label="Terms" />

      <div className="mb-6">
        <label
          className="flex cursor-pointer items-start gap-3"
          htmlFor="agreed"
        >
          <Checkbox
            id="agreed"
            checked={fields.agreed}
            onCheckedChange={(checked) => set("agreed", checked === true)}
            className={errors.agreed ? "border-red-400" : ""}
          />
          <span className="text-sm leading-relaxed text-(--color-neutral700)">
            I confirm this package is open-source, MIT-licensed, and compliant
            with the{" "}
            <Link
              href="/community"
              className="underline underline-offset-2 hover:text-(--color-primary600)"
            >
              Community Guidelines
            </Link>
            .
          </span>
        </label>
        <FieldError message={errors.agreed} />
      </div>
    </SubmitFormShell>
  );
}
