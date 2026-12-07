import type { Metadata } from "next";
import { cmsImageUrl } from "@/features/cms/lib/image-url";
import { buildOgImageUrl } from "@/features/cms/lib/og-image-url";
import { joinTitle, pageDescription, pageTitle } from "@/features/cms/lib/seo";
import { cmsClient } from "@/features/cms/lib/strapi";

export const skillMetadata = async (documentId: string): Promise<Metadata> => {
  const document = await cmsClient
    .collection("api::skill.skill")
    .findOne(documentId, {
      fields: ["name", "description"],
      populate: {
        icon: true,
        url_alias: true,
        owner: true,
      },
    });

  const { name, description } = document.data;
  const owner = document.data.owner as { name?: string | null } | null;
  const icon = (document.data as Record<string, unknown>).icon as
    | { url?: string }
    | null
    | undefined;
  const urlAlias = (document.data as Record<string, unknown>).url_alias as
    | { url_path?: string }[]
    | null
    | undefined;

  const webUrl =
    process.env.NEXT_PUBLIC_WEB_URL ?? "https://community.strapi.io";
  const pageUrl = urlAlias?.[0]?.url_path
    ? `${webUrl}${urlAlias[0].url_path}`
    : undefined;

  const iconUrl = icon?.url ? cmsImageUrl(icon.url) : undefined;
  const ogImageUrl = buildOgImageUrl(webUrl, {
    name: name ?? "",
    type: "Skill",
    icon: iconUrl,
    description: description ?? undefined,
  });

  const title = joinTitle(name, "Skill", owner?.name && `by ${owner.name}`);
  const desc = pageDescription(
    description,
    `AI agent skill for Strapi${owner?.name ? ` by ${owner.name}` : ""}.`,
    "See what the skill does, its SKILL.md and source code on the Strapi Community.",
  );
  return {
    title: pageTitle(title),
    description: desc,
    authors: owner?.name ? [{ name: owner.name }] : undefined,
    alternates: {
      canonical: pageUrl,
    },
    openGraph: {
      title,
      description: desc,
      type: "website",
      url: pageUrl,
      images: [{ url: ogImageUrl, width: 1200, height: 630, alt: name ?? "" }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description: desc,
      images: [ogImageUrl],
    },
  };
};
