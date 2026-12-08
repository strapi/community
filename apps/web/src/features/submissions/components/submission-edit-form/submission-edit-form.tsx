"use client";

import { ArrowLeftIcon, ArrowUpRightIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { cmsImageUrl } from "@/features/cms/lib/image-url";
import {
  FieldError,
  Label,
  SectionDivider,
  Textarea,
} from "@/features/submit/components/field";
import { ImageUpload } from "@/features/submit/components/image-upload";
import { ReadmeField } from "@/features/submit/components/readme-field";
import { cn } from "@/lib/utils";
import {
  getSubmission,
  updateSubmission,
  uploadSubmissionImage,
} from "../../lib/submission-edit";
import { SUBMISSION_TYPE_CONFIG } from "../../lib/submission-types";
import type {
  SubmissionCategory,
  SubmissionDetail,
  // SubmissionMaintainer,
  SubmissionType,
} from "../../lib/types";
import {
  DESCRIPTION_MAX_LENGTH,
  type SubmissionFormValues,
  validateSubmissionForm,
} from "../../lib/validation";
import { CategoryPicker } from "./category-picker";
import { DangerZone } from "./danger-zone";

// import { MaintainerPicker } from "./maintainer-picker";

// Maintainer editing is temporarily commented out throughout this file —
// adding/removing maintainers was immediate with no consent from the added
// user, and will be replaced by an invite flow. `maintainers` is also
// dropped from the CMS edit whitelists (apps/cms/src/api/{package,template}/
// controllers) the same way. `MaintainerPicker`, `findUserBySlug` and the
// `maintainers` field on `SubmissionUpdateData` are left in place; uncomment
// the import above, the `maintainers` state, its load/save lines, and the
// JSX block below together (and re-add the whitelist entries) to re-enable.

function BackLink({ href }: { href: string }) {
  return (
    <Link
      href={href}
      className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-(--color-neutral700) hover:text-(--color-primary600)"
    >
      <ArrowLeftIcon className="size-4" />
      Back to submissions
    </Link>
  );
}

/** Links to the live public page — `null` until it's been approved and published (and always for showcases, which have no page). */
function ViewPageLink({ url }: { url: string | null }) {
  if (!url) return null;

  return (
    <Link
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-(--color-neutral700) hover:text-(--color-primary600)"
    >
      View live page
      <ArrowUpRightIcon className="size-4" />
    </Link>
  );
}

export function SubmissionEditForm({
  type,
  documentId,
  allCategories,
  backHref,
}: {
  type: SubmissionType;
  documentId: string;
  allCategories: SubmissionCategory[];
  backHref: string;
}) {
  const [detail, setDetail] = useState<SubmissionDetail | null>(null);
  const [loading, setLoading] = useState(true);

  const [values, setValues] = useState<SubmissionFormValues>({
    name: "",
    description: "",
    link: "",
  });
  const [readme, setReadme] = useState("");
  const [readmeAutoSync, setReadmeAutoSync] = useState(true);
  const [categories, setCategories] = useState<SubmissionCategory[]>([]);
  // const [maintainers, setMaintainers] = useState<SubmissionMaintainer[]>([]);
  const [logoFile, setLogoFile] = useState<File | null>(null);

  const [touched, setTouched] = useState<
    Partial<Record<keyof SubmissionFormValues, boolean>>
  >({});
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;

    getSubmission(type, documentId).then((fetched) => {
      if (!active || !fetched) {
        setLoading(false);
        return;
      }

      setDetail(fetched);
      setValues({
        name: fetched.name ?? "",
        description: fetched.description ?? "",
        link: fetched.link ?? "",
      });
      setReadme(fetched.readme ?? "");
      // Syncing is the default — `readme_auto_sync` is `null` for anything
      // created before this field existed, and that must default to
      // synced, not to "manual edit".
      setReadmeAutoSync(fetched.readme_auto_sync !== false);
      setCategories(fetched.categories ?? []);
      // setMaintainers(fetched.maintainers ?? []);
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, [type, documentId]);

  if (loading) {
    return (
      <div className="flex flex-col gap-4">
        <BackLink href={backHref} />
        <div className="rounded-md border border-(--color-neutral150) bg-white p-6 text-sm text-(--color-neutral600)">
          Loading…
        </div>
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="flex flex-col gap-4">
        <BackLink href={backHref} />
        <div className="rounded-md border border-(--color-neutral150) bg-white p-6 text-sm text-(--color-neutral600)">
          This submission couldn't be loaded.
        </div>
      </div>
    );
  }

  const config = SUBMISSION_TYPE_CONFIG[type];
  const isOwner = detail.isOwner;
  // Entries predating the moderation workflow have no `overall_status`
  // at all — those stay editable rather than being permanently locked out.
  const isEditable =
    !detail.overall_status || detail.overall_status === "approved";
  const errors = validateSubmissionForm(type, values);
  const currentImageUrl = detail.image?.url;

  const markTouched = (name: keyof SubmissionFormValues) =>
    setTouched((prev) => ({ ...prev, [name]: true }));

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!isOwner || !isEditable) return;

    if (Object.keys(errors).length > 0) {
      setSubmitAttempted(true);
      setTouched({ name: true, description: true, link: true });
      return;
    }

    setSubmitting(true);

    if (logoFile) {
      const url = await uploadSubmissionImage(type, documentId, logoFile);
      if (!url) {
        setSubmitting(false);
        return;
      }
      setLogoFile(null);
      // The core `update` route's response below doesn't populate media
      // relations, so reflect the new image immediately here rather than
      // waiting on a reload to show it.
      setDetail((prev) => (prev ? { ...prev, image: { url } } : prev));
    }

    const updated = await updateSubmission(type, documentId, {
      name: values.name.trim(),
      description: values.description.trim(),
      categories: categories.map((category) => category.documentId),
      // maintainers: maintainers.map((maintainer) => maintainer.documentId),
      readme,
      readme_auto_sync: readmeAutoSync,
      ...(config.link && { link: values.link.trim() }),
    });

    setSubmitting(false);

    if (updated) {
      setDetail((prev) => (prev ? { ...prev, ...updated, isOwner } : prev));
      toast.success("Submission updated.");
    }
  };

  const disabled = !isOwner || !isEditable || submitting;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <BackLink href={backHref} />
        <ViewPageLink url={detail.url} />
      </div>

      {!isOwner && (
        <div className="rounded-md border border-(--color-neutral150) bg-(--color-neutral100) px-4 py-3 text-sm text-(--color-neutral700)">
          You don't own this {config.noun} (or manage its owning organization),
          so these fields are read-only.
        </div>
      )}

      {isOwner && !isEditable && (
        <div className="rounded-md border border-(--color-neutral150) bg-(--color-neutral100) px-4 py-3 text-sm text-(--color-neutral700)">
          This submission can't be edited until it's been approved.
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        noValidate
        className="flex flex-col gap-4 rounded-md border border-(--color-neutral150) bg-white p-6 shadow-sm"
      >
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="name" required>
            Name
          </Label>
          <Input
            id="name"
            value={values.name}
            disabled={disabled}
            onChange={(e) =>
              setValues((prev) => ({ ...prev, name: e.target.value }))
            }
            onBlur={() => markTouched("name")}
            className={
              (touched.name || submitAttempted) && errors.name
                ? "border-red-400"
                : ""
            }
          />
          {(touched.name || submitAttempted) && (
            <FieldError message={errors.name} />
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="description" required={config.descriptionRequired}>
              Description
            </Label>
            <span
              className={cn(
                "text-xs text-(--color-neutral600)",
                values.description.length > DESCRIPTION_MAX_LENGTH &&
                  "text-red-600",
              )}
            >
              {values.description.length}/{DESCRIPTION_MAX_LENGTH}
            </span>
          </div>
          <Textarea
            id="description"
            value={values.description}
            disabled={disabled}
            onChange={(v) => setValues((prev) => ({ ...prev, description: v }))}
            rows={3}
            hasError={Boolean(
              (touched.description || submitAttempted) && errors.description,
            )}
          />
          {(touched.description || submitAttempted) && (
            <FieldError message={errors.description} />
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="image_file">{config.imageLabel}</Label>
          <div className="flex items-start gap-4">
            {!logoFile && currentImageUrl && (
              <Image
                src={cmsImageUrl(currentImageUrl)}
                alt=""
                width={64}
                height={64}
                className="h-16 w-16 shrink-0 rounded-lg border border-(--color-neutral150) object-contain"
              />
            )}
            <div
              className={cn(
                "min-w-0 flex-1",
                disabled && "pointer-events-none opacity-50",
              )}
            >
              {/* `display: contents` keeps the fieldset out of the flex
                  layout while still propagating `disabled` to every
                  descendant form control inside `ImageUpload` (its hidden
                  file input and buttons) — the opacity/pointer-events
                  styling above lives on the normal-box wrapper instead,
                  since a `display: contents` element renders no box of
                  its own to apply them to. */}
              <fieldset disabled={disabled} className="contents">
                <ImageUpload file={logoFile} onChange={setLogoFile} />
              </fieldset>
            </div>
          </div>
        </div>

        {config.link && (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="link" required={config.link.required}>
              {config.link.label}
            </Label>
            <Input
              id="link"
              value={values.link}
              disabled={disabled}
              placeholder="https://example.com"
              onChange={(e) =>
                setValues((prev) => ({ ...prev, link: e.target.value }))
              }
              onBlur={() => markTouched("link")}
              className={
                (touched.link || submitAttempted) && errors.link
                  ? "border-red-400"
                  : ""
              }
            />
            {(touched.link || submitAttempted) && (
              <FieldError message={errors.link} />
            )}
          </div>
        )}

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="category_select">Categories</Label>
          <CategoryPicker
            allCategories={allCategories}
            selected={categories}
            onChange={setCategories}
            disabled={disabled}
          />
        </div>

        {/*
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="maintainer_search">Maintainers</Label>
          <MaintainerPicker
            selected={maintainers}
            onAdd={(maintainer) =>
              setMaintainers((prev) => [...prev, maintainer])
            }
            onRemove={(id) =>
              setMaintainers((prev) => prev.filter((m) => m.documentId !== id))
            }
            disabled={disabled}
          />
        </div>
        */}

        {config.readmeSource && (
          <>
            <SectionDivider label="Readme" />

            <ReadmeField
              source={config.readmeSource}
              readme={readme}
              autoSync={readmeAutoSync}
              onReadmeChange={setReadme}
              onAutoSyncChange={setReadmeAutoSync}
              disabled={disabled}
            />
          </>
        )}

        {config.hasRepository && (
          <>
            <SectionDivider
              label={
                config.hasPackageLocation
                  ? "Registry & repository"
                  : "Repository"
              }
            />

            <p className="text-xs text-(--color-neutral600)">
              We do not support updating this at the moment.
            </p>

            {config.hasPackageLocation && (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="package_location">Registry location</Label>
                <Input
                  id="package_location"
                  value={detail.package_location ?? ""}
                  disabled
                />
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="git_repository">Git repository</Label>
              <Input
                id="git_repository"
                value={detail.git_repository ?? ""}
                disabled
              />
            </div>
          </>
        )}

        {isOwner && (
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={disabled}
              className="rounded-md bg-(--color-primary600) px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? "Saving…" : "Save"}
            </button>
          </div>
        )}
      </form>

      {isOwner && (
        <DangerZone
          type={type}
          documentId={documentId}
          name={detail.name}
          backHref={backHref}
        />
      )}
    </div>
  );
}
