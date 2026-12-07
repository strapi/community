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
  URL_RE,
} from "@/features/submit/lib/validation";
import type {
  FieldErrors,
  RepositoryFormFields,
} from "@/features/submit/types";
import { cn } from "@/lib/utils";

interface TemplateFormFields extends RepositoryFormFields {
  template_name: string;
  demo_url: string;
}

const INITIAL: TemplateFormFields = {
  template_name: "",
  repository_url: "",
  demo_url: "",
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

function validate(f: TemplateFormFields): FieldErrors<TemplateFormFields> {
  const e: FieldErrors<TemplateFormFields> = {};
  if (!f.template_name.trim()) e.template_name = "Template name is required.";
  if (!f.description.trim()) e.description = "Description is required.";
  else if (f.description.trim().length > DESCRIPTION_MAX_LENGTH)
    e.description = `Description must be ${DESCRIPTION_MAX_LENGTH} characters or fewer.`;
  if (!f.repository_url.trim())
    e.repository_url = "Repository URL is required.";
  else if (!URL_RE.test(f.repository_url.trim()))
    e.repository_url = "Must be a valid https:// URL.";
  if (f.demo_url.trim() && !URL_RE.test(f.demo_url.trim()))
    e.demo_url = "Must be a valid https:// URL.";
  if (!f.agreed) e.agreed = "You must agree to the terms to continue.";
  if (f.owner_type === "plugin::better-auth.organization" && !f.owner_id)
    e.owner_id = "Select an organization to submit as.";
  return e;
}

function buildFormData(
  fields: TemplateFormFields,
  recaptchaToken: string,
): FormData {
  const form = new FormData();
  form.append("template_name", fields.template_name.trim());
  form.append("repository_url", fields.repository_url.trim());
  form.append("demo_url", fields.demo_url.trim());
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
    title: "Quick review",
    body: "Templates go through a simplified review process — no automated checks, just a manual approval.",
  },
  {
    title: "Get discovered",
    body: "Approved templates are listed in the marketplace and discoverable by the Strapi community.",
  },
];

export function SubmitTemplateForm({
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
    apiEndpoint: "/api/submit-template",
    submissionKind: "templates",
    recaptchaAction: "submit_template",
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
      title="Submit a Template"
      subtitle={
        <>
          Share your Strapi starter template with the community. All submissions
          are reviewed before being listed in the marketplace. We&rsquo;ll reach
          out if we need more information.{" "}
          <Link
            href="/community"
            className="underline underline-offset-2 hover:text-(--color-primary600)"
          >
            Community Guidelines
          </Link>
        </>
      }
      reviewSteps={REVIEW_STEPS}
      contentType="template"
      success={success}
      submitting={submitting}
      submitLabel="Submit Template"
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
          Choose whether this template belongs to your personal account or to
          one of the organizations you administer.
        </Hint>
      </div>

      <div className="mb-5">
        <Label htmlFor="template_name" required>
          Template Name
        </Label>
        <Input
          id="template_name"
          value={fields.template_name}
          onChange={(e) => set("template_name", e.target.value)}
          placeholder="e.g. Strapi Blog Starter"
          className={errors.template_name ? "border-red-400" : ""}
          autoComplete="off"
        />
        <FieldError message={errors.template_name} />
      </div>

      <div className="mb-5">
        <div className="flex items-center justify-between">
          <Label htmlFor="description" required>
            Template Description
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
          placeholder="Tell us about your template — what it includes and what use cases it covers."
          rows={4}
          hasError={!!errors.description}
        />
        <FieldError message={errors.description} />
      </div>

      <div className="mb-5">
        <Label htmlFor="repository_url" required>
          Repository URL
        </Label>
        <Input
          id="repository_url"
          type="url"
          value={fields.repository_url}
          onChange={(e) => set("repository_url", e.target.value)}
          placeholder="https://github.com/org/repo"
          className={errors.repository_url ? "border-red-400" : ""}
        />
        <FieldError message={errors.repository_url} />
        <Hint>GitHub, GitLab, Bitbucket, or any public repository URL.</Hint>
      </div>

      <ReadmeField
        className="mb-5"
        source="git repository"
        readme={fields.readme}
        autoSync={fields.readme_auto_sync}
        onReadmeChange={(v) => set("readme", v)}
        onAutoSyncChange={(v) => set("readme_auto_sync", v)}
        placeholder="Paste your template's README or any additional documentation here."
      />

      <div className="mb-5">
        <Label htmlFor="demo_url">Live Demo URL</Label>
        <Input
          id="demo_url"
          type="url"
          value={fields.demo_url}
          onChange={(e) => set("demo_url", e.target.value)}
          placeholder="https://my-template-demo.com"
          className={errors.demo_url ? "border-red-400" : ""}
        />
        <FieldError message={errors.demo_url} />
        <Hint>A live preview URL, if available.</Hint>
      </div>

      <div className="mb-5">
        <Label htmlFor="logo_file">Template Logo / Screenshot</Label>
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
          htmlFor="agreed"
          className="flex cursor-pointer items-start gap-3"
        >
          <Checkbox
            id="agreed"
            checked={fields.agreed}
            onCheckedChange={(checked) => set("agreed", checked === true)}
            className={errors.agreed ? "border-red-400" : ""}
          />
          <span className="text-sm leading-relaxed text-(--color-neutral700)">
            I confirm this template is open-source and compliant with the{" "}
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
