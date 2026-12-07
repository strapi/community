import { Button, Container } from "@repo/strapi-ui";
import type { Data } from "@strapi/types";
import { ExternalLink, Star } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { AvatarPile } from "@/components/content/avatar-pile";
import { CodeBlock } from "@/components/content/code-block";
import { GitProviderLogo } from "@/components/content/git-provider-logo";
import { ContentLabels } from "@/components/content/label-icons";
import { Markdown } from "@/components/content/markdown";
import { SidebarSection } from "@/components/content/sidebar-section/sidebar-section";
import { Navigation } from "@/components/layout/navigation";
import type { CommunityCTAData } from "@/features/cms/lib/community-cta";
import { cmsImageUrl } from "@/features/cms/lib/image-url";
import type { SkillPageData } from "@/features/cms/pages/skill/page";
import { CTASection } from "@/features/cms/sections/cta/cta";
import { EditContentButton } from "@/features/submissions/components/edit-content-button";
import {
  gitFolderUrl,
  gitIssuesUrl,
  skillsInstallSource,
} from "@/lib/git-repository";
import type { Owner } from "@/utils/types";

/** A skill found in the repository — see `skills` on the CMS skill type. */
type SkillEntry = { name: string; description: string; path: string };

type Props = {
  document: SkillPageData;
  communityCta?: CommunityCTAData | null;
};

const SkillTemplate = ({ document, communityCta }: Props) => {
  // Skill categories have no pages of their own (yet) — plain tags.
  const categories = (document.categories ?? []) as {
    documentId: string;
    name: string;
  }[];
  const owner = document.owner as Owner;
  const maintainers = document.maintainers ?? [];
  const githubStars = document.stars;
  // Filled by the CMS from the SKILL.md files in the repository.
  const skills = (
    Array.isArray(document.skills) ? document.skills : []
  ) as SkillEntry[];
  const installSource = document.git_repository
    ? skillsInstallSource(document.git_repository)
    : null;

  return (
    <>
      <Navigation theme="light" />
      <Container>
        <div className="grid grid-cols-1 gap-6 sm:gap-8 pb-8 sm:pb-12 lg:pb-16 lg:grid-cols-12 mt-6 sm:mt-10">
          {/* ── Left column ── */}
          <section className="lg:col-span-8 space-y-6 sm:space-y-8">
            {/* Header */}
            <div className="flex items-center justify-between gap-5">
              <div className="flex items-center gap-5">
                <div className="shrink-0 h-16 w-16 rounded-lg overflow-hidden border border-(--color-neutral150) bg-white flex items-center justify-center">
                  <Image
                    src={
                      document.icon
                        ? cmsImageUrl(document.icon.url)
                        : "/package-fallback-icon.png"
                    }
                    width={64}
                    height={64}
                    alt={`${document.name} logo`}
                    className="object-contain"
                  />
                </div>
                <div>
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <h1 className="text-3xl font-bold text-(--color-primary700)">
                      {document.name}
                    </h1>
                    <ContentLabels labels={document.labels} />
                  </div>
                  {owner && (
                    <p>
                      By{" "}
                      <Link
                        href={owner.url_alias?.[0]?.url_path!}
                        className="items-center gap-1.5 text-sm font-medium text-(--color-primary700) hover:underline"
                      >
                        {owner.name}
                      </Link>
                    </p>
                  )}
                </div>
              </div>
              <EditContentButton
                type="skill"
                documentId={document.documentId}
              />
            </div>

            {document.description && (
              <p className="text-lg text-(--color-neutral700)">
                {document.description}
              </p>
            )}

            {/* Install — the skills CLI works across coding agents. */}
            {installSource && (
              <section>
                <h3 className="mb-2 font-semibold">Install</h3>
                <CodeBlock
                  language="bash"
                  value={`npx skills add ${installSource}`}
                  copyable
                />
                {skills.length > 1 && (
                  <p className="mt-2 text-sm text-(--color-neutral600)">
                    Installs any of the {skills.length} skills below; add{" "}
                    <code>--skill &lt;name&gt;</code> to pick one.
                  </p>
                )}
              </section>
            )}
            {/* The skills in a multi-skill repository */}
            {skills.length > 1 && document.git_repository && (
              <section>
                <h2 className="mb-4 text-[21px] font-semibold text-(--color-neutral900)">
                  Skills in this repository
                </h2>
                <ul className="divide-y divide-(--color-neutral200) rounded-md border border-(--color-neutral200)">
                  {skills.map((skill) => (
                    <li key={skill.path} className="p-4">
                      <Link
                        href={gitFolderUrl(
                          document.git_repository!,
                          skill.path,
                        )}
                        target="_blank"
                        rel="noopener"
                        className="font-mono text-sm font-semibold text-(--color-primary700) hover:underline"
                      >
                        {skill.name}
                      </Link>
                      <p className="mt-1 line-clamp-3 text-sm text-(--color-neutral700)">
                        {skill.description}
                      </p>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {/* SKILL.md of a single-skill repo, else the README (synced) */}
            {document.readme && <Markdown markdown={document.readme} />}
          </section>

          {/* ── Sidebar ── */}
          <aside className="lg:col-span-4">
            <div className="sticky top-28">
              {document.git_repository && (
                <Button
                  asChild
                  size="lg"
                  className="w-full justify-center mb-4"
                >
                  <Link
                    href={document.git_repository}
                    target="_blank"
                    rel="noopener"
                  >
                    View source
                    <ExternalLink className="h-4 w-4" />
                  </Link>
                </Button>
              )}

              {/* Stats */}
              {githubStars != null && (
                <SidebarSection title="Stats">
                  <div className="space-y-2 text-sm text-(--color-neutral700)">
                    {githubStars != null && (
                      <div className="flex items-center gap-2">
                        <Star className="h-4 w-4 fill-yellow-400 text-yellow-400 shrink-0" />
                        <span>{githubStars.toLocaleString()} GitHub stars</span>
                      </div>
                    )}
                  </div>
                </SidebarSection>
              )}

              {/* Useful links */}
              {document.git_repository && (
                <SidebarSection title="Useful Links">
                  <div className="space-y-2 flex flex-col">
                    {document.git_repository && (
                      <GitProviderLogo url={document.git_repository} />
                    )}
                  </div>
                </SidebarSection>
              )}

              {/* Categories */}
              {categories.length > 0 && (
                <SidebarSection title="Categories">
                  <div className="flex flex-wrap gap-2">
                    {categories.map((cat) => (
                      <span
                        key={cat.documentId}
                        className="rounded-md border border-(--color-neutral200) px-2.5 py-1 text-xs text-(--color-neutral700)"
                      >
                        {cat.name}
                      </span>
                    ))}
                  </div>
                </SidebarSection>
              )}

              {/* Maintainers */}
              {maintainers.length > 0 && (
                <SidebarSection title="Maintainers">
                  <div className="space-y-3">
                    {maintainers.map((m) => (
                      <AvatarPile clickable key={m.documentId} items={[m]} />
                    ))}
                  </div>
                </SidebarSection>
              )}

              {/* Report an issue */}
              {document.git_repository && (
                <Button
                  asChild
                  variant="secondary"
                  size="lg"
                  className="mt-2 w-full justify-center"
                >
                  <Link
                    href={gitIssuesUrl(document.git_repository)}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Report an issue
                  </Link>
                </Button>
              )}
            </div>
          </aside>
        </div>
      </Container>
      {communityCta && (
        <CTASection
          section={
            { cta: communityCta } as unknown as Data.Component<"sections.cta">
          }
        />
      )}
    </>
  );
};

export { SkillTemplate };
