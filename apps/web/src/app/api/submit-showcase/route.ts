import { type NextRequest, NextResponse } from "next/server";
import { hasSession } from "@/features/submit/server/session";
import {
  ALLOWED_IMAGE_TYPES,
  MAX_LOGO_SIZE,
  parseCategories,
  str,
  uploadImageToStrapi,
} from "@/features/submit/server/strapi";

const LOG = "submit-showcase";

export async function POST(req: NextRequest) {
  if (!(await hasSession(req))) {
    return NextResponse.json(
      { error: "You need to be signed in to submit." },
      { status: 401 },
    );
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json({ error: "Invalid form data." }, { status: 400 });
  }

  const title = str(formData.get("showcase_name"));
  const url = str(formData.get("url"));
  const description = str(formData.get("description"));
  const agreed = formData.get("submitter_agreed_to_terms") === "true";
  const owner_type_raw = str(formData.get("owner_type"));
  const owner_id = str(formData.get("owner_id"));
  const owner_type =
    owner_type_raw === "plugin::better-auth.organization"
      ? "plugin::better-auth.organization"
      : "plugin::better-auth.user";

  const errors: string[] = [];
  if (!title) errors.push("Project name is required.");
  if (!url) errors.push("Live URL is required.");
  else if (!/^https?:\/\//i.test(url))
    errors.push("Live URL must be a valid https:// URL.");
  if (!description) errors.push("Description is required.");
  if (owner_type === "plugin::better-auth.organization" && !owner_id)
    errors.push("Select an organization to submit as.");
  if (!agreed) errors.push("You must agree to the terms.");
  const imageFile = formData.get("logo_file");
  if (!(imageFile instanceof File) || imageFile.size === 0)
    errors.push("A screenshot of the project is required.");
  if (errors.length > 0) return NextResponse.json({ errors }, { status: 422 });

  let imageFileId: number | null = null;
  if (imageFile instanceof File) {
    if (!ALLOWED_IMAGE_TYPES.includes(imageFile.type)) {
      return NextResponse.json(
        { error: "Screenshot must be a PNG, JPEG, SVG, or WebP image." },
        { status: 422 },
      );
    }
    if (imageFile.size > MAX_LOGO_SIZE) {
      return NextResponse.json(
        { error: "Screenshot must be smaller than 2 MB." },
        { status: 422 },
      );
    }
    imageFileId = await uploadImageToStrapi(imageFile, LOG);
    if (!imageFileId) {
      console.error(`[${LOG}] Screenshot upload failed.`);
      return NextResponse.json(
        { error: "The screenshot could not be uploaded. Please try again." },
        { status: 502 },
      );
    }
  }

  const payload = {
    title,
    url,
    description,
    categories_list: parseCategories(formData.get("categories_list")),
    submission_notes: str(formData.get("submission_notes")),
    submitter_agreed_to_terms: true,
    image: imageFileId,
    owner_type,
    owner_id:
      owner_type === "plugin::better-auth.organization" ? owner_id : null,
  };

  // The actual creation happens client-side, straight against the CMS
  // (see features/submit/lib/create-submission.ts) with the caller's own
  // better-auth session cookie — that's what the CMS checks `owner_id`
  // against (must be an org the submitter administers), so this route
  // only shapes the payload; it doesn't itself authorize the owner choice.
  return NextResponse.json({ success: true, payload }, { status: 200 });
}
