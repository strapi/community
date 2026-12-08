import type { GetQueryParams } from "@repo/strapi-client";
import type { Modules, UID } from "@strapi/types";
import { JsonLd } from "@/components/content/json-ld";
import { PageContext } from "@/features/analytics";
import { fetchCommunityCTA } from "@/features/cms/lib/community-cta";
import { cmsImageUrl } from "@/features/cms/lib/image-url";
import { cmsClient } from "@/features/cms/lib/strapi";
import { templateSchema } from "@/features/cms/lib/structured-data";
import { SkillTemplate } from "@/features/cms/pages/skill";

const contentType = "api::skill.skill" satisfies UID.ContentType;

const query = {
  populate: {
    icon: true,
    labels: true,
    categories: true,
    // `owner` is polymorphic (user or organization). The content API drops
    // a polymorphic relation populated with `populate: "*"`, so populate
    // each possible type explicitly.
    owner: {
      on: {
        "plugin::better-auth.user": { populate: { url_alias: true } },
        "plugin::better-auth.organization": { populate: { url_alias: true } },
      },
    },
    maintainers: {
      populate: {
        profile: true,
        url_alias: true,
      },
    },
  },
} satisfies GetQueryParams<typeof contentType>;

export type SkillPageData = Modules.Documents.Result<
  typeof contentType,
  typeof query
>;

type Props = {
  documentId: string;
  path: string;
};

const SkillPage = async ({ documentId, path }: Props) => {
  const [document, communityCta] = await Promise.all([
    cmsClient.collection(contentType).findOne(documentId, query),
    fetchCommunityCTA(),
  ]);

  return (
    <>
      <PageContext
        page_type="skill_detail"
        content_id={document.data.documentId}
        content_name={document.data.name ?? undefined}
        content_category={document.data.categories?.[0]?.name ?? undefined}
      />
      {/* Same SoftwareSourceCode shape as templates — a skill is code in a repo. */}
      <JsonLd
        data={templateSchema(path, {
          ...document.data,
          imageUrl: document.data.icon
            ? cmsImageUrl(document.data.icon.url)
            : undefined,
          owner: document.data.owner as never,
        })}
      />
      <SkillTemplate document={document.data} communityCta={communityCta} />
    </>
  );
};

export { SkillPage };
