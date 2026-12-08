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
import { SubmitFormShell } from "@/features/submit/components/submit-form-shell";
import { useSubmitForm } from "@/features/submit/hooks/use-submit-form";
import {
  DESCRIPTION_MAX_LENGTH,
  URL_RE,
} from "@/features/submit/lib/validation";
import type { BaseFormFields, FieldErrors } from "@/features/submit/types";
import { cn } from "@/lib/utils";

interface ShowcaseFormFields extends BaseFormFields {
  showcase_name: string;
  url: string;
}

const INITIAL: ShowcaseFormFields = {
  showcase_name: "",
  url: "",
  description: "",
  logo_file: null,
  categories_list: [],
  submission_notes: "",
  agreed: false,
  owner_type: "plugin::better-auth.user",
  owner_id: null,
};

function validate(f: ShowcaseFormFields): FieldErrors<ShowcaseFormFields> {
  const e: FieldErrors<ShowcaseFormFields> = {};
  if (!f.showcase_name.trim()) e.showcase_name = "Project name is required.";
  if (!f.url.trim()) e.url = "Live URL is required.";
  else if (!URL_RE.test(f.url.trim())) e.url = "Must be a valid https:// URL.";
  if (!f.description.trim()) e.description = "Description is required.";
  else if (f.description.trim().length > DESCRIPTION_MAX_LENGTH)
    e.description = `Description must be ${DESCRIPTION_MAX_LENGTH} characters or fewer.`;
  if (!f.logo_file) e.logo_file = "A screenshot of the project is required.";
  if (!f.agreed) e.agreed = "You must agree to the terms to continue.";
  if (f.owner_type === "plugin::better-auth.organization" && !f.owner_id)
    e.owner_id = "Select an organization to submit as.";
  return e;
}

function buildFormData(
  fields: ShowcaseFormFields,
  recaptchaToken: string,
): FormData {
  const form = new FormData();
  form.append("showcase_name", fields.showcase_name.trim());
  form.append("url", fields.url.trim());
  form.append("description", fields.description.trim());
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
    title: "Quick check",
    body: "We make sure the live site is up and reachable.",
  },
  {
    title: "Manual review",
    body: "Our team checks that the project is built with Strapi and is a good fit for the showcase.",
  },
  {
    title: "Get featured",
    body: "Approved projects are added to the Strapi showcase for the community to discover.",
  },
];

export function SubmitShowcaseForm({
  initialCategories,
}: {
  initialCategories: string[];
}) {
  // Submitting requires an account — see SubmitTemplateForm for the
  // sign-in redirect and "Submit as" ownership reasoning.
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
    apiEndpoint: "/api/submit-showcase",
    submissionKind: "showcases",
    recaptchaAction: "submit_showcase",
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
      title="Submit a Showcase"
      subtitle={
        <>
          Built something with Strapi? Share it with the community. All
          submissions are reviewed before being added to the showcase.
          We&rsquo;ll reach out if we need more information.{" "}
          <Link
            href="/community"
            className="underline underline-offset-2 hover:text-(--color-primary600)"
          >
            Community Guidelines
          </Link>
        </>
      }
      reviewSteps={REVIEW_STEPS}
      contentType="showcase"
      success={success}
      submitting={submitting}
      submitLabel="Submit Showcase"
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
          Choose whether this project belongs to your personal account or to one
          of the organizations you administer.
        </Hint>
      </div>

      <div className="mb-5">
        <Label htmlFor="showcase_name" required>
          Project Name
        </Label>
        <Input
          id="showcase_name"
          value={fields.showcase_name}
          onChange={(e) => set("showcase_name", e.target.value)}
          placeholder="e.g. Acme Corporate Website"
          className={errors.showcase_name ? "border-red-400" : ""}
          autoComplete="off"
        />
        <FieldError message={errors.showcase_name} />
      </div>

      <div className="mb-5">
        <Label htmlFor="url" required>
          Live URL
        </Label>
        <Input
          id="url"
          type="url"
          value={fields.url}
          onChange={(e) => set("url", e.target.value)}
          placeholder="https://www.example.com"
          className={errors.url ? "border-red-400" : ""}
        />
        <FieldError message={errors.url} />
        <Hint>The public website or app built with Strapi.</Hint>
      </div>

      <div className="mb-5">
        <div className="flex items-center justify-between">
          <Label htmlFor="description" required>
            Description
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
          placeholder="What is the project, and how does it use Strapi?"
          rows={4}
          hasError={!!errors.description}
        />
        <FieldError message={errors.description} />
      </div>

      <div className="mb-5">
        <Label htmlFor="logo_file" required>
          Screenshot
        </Label>
        <ImageUpload
          file={fields.logo_file}
          onChange={(f) => set("logo_file", f)}
          hasError={!!errors.logo_file}
        />
        <FieldError message={errors.logo_file as string} />
        <Hint>
          A screenshot of the live site, shown on the showcase page. PNG, JPEG,
          SVG or WebP, up to 2 MB.
        </Hint>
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
            I confirm this project is built with Strapi, that I may share it
            publicly, and that it complies with the{" "}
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
