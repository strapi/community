import { Container } from "@repo/strapi-ui";
import type { Data } from "@strapi/types";
import {
  AppWindow,
  CalendarDays,
  ExternalLink,
  LayoutGrid,
  MapPin,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { ContentCard } from "@/components/content/card";
import { Markdown } from "@/components/content/markdown";
import { ProfileLinks } from "@/components/content/profile-links";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { Hero, HeroSection } from "@/components/layout/hero";
import { Navigation } from "@/components/layout/navigation";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { CommunityCTAData } from "@/features/cms/lib/community-cta";
import { cmsImageUrl } from "@/features/cms/lib/image-url";
import type { UserPageData } from "@/features/cms/pages/user/page";
import { CTASection } from "@/features/cms/sections/cta/cta";
import { ImpersonateButton } from "@/features/impersonation/components/impersonate-button";
import { toProfileLinks } from "@/lib/profile-links";
import type { RelatedContentItems } from "@/utils/types";

type Props = {
  document: UserPageData;
  relatedContent: RelatedContentItems;
  communityCta?: CommunityCTAData | null;
};

const UserTemplate = ({ document, relatedContent, communityCta }: Props) => {
  const { templates, packages, skills = [] } = relatedContent;
  const noRelatedContent =
    templates.length === 0 && packages.length === 0 && skills.length === 0;
  const defaultTab =
    document.profile?.readme || noRelatedContent ? "about" : "content";

  return (
    <>
      <Navigation theme="dark" />
      <Hero>
        <HeroSection>
          <div className="px-5 sm:px-10 lg:px-14 py-10 sm:py-16 lg:py-26">
            <div className="mb-6">
              <Breadcrumbs />
            </div>
            {/* Logo + Name */}
            <div className="mb-6 sm:flex items-center gap-5">
              <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-(--color-primary600) bg-white">
                {document.image ? (
                  <Image
                    src={cmsImageUrl(document.image)}
                    width={118}
                    height={118}
                    alt={document.name ?? ""}
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <span className="text-2xl font-bold text-(--color-neutral900)">
                    {document.name?.[0]?.toUpperCase()}
                  </span>
                )}
              </div>
              <div>
                <h1 className="text-4xl sm:text-5xl leading-[1.1] tracking-tight mt-2 sm:mt-0 font-semibold text-white!">
                  {document.name}
                </h1>
                {document.profile?.subtitle && (
                  <p className="mt-1 text-[19px] text-(--color-hero-muted)">
                    {document.profile.subtitle}
                  </p>
                )}
              </div>
            </div>
            <div>
              {/* Description */}
              {document.profile?.bio && (
                <p className="mb-6 max-w-xl text-md leading-6 text-(--color-hero-muted)">
                  {document.profile.bio}
                </p>
              )}
            </div>
            <div>
              {/* Metadata */}
              <div className="mb-8 md:flex flex-wrap items-center gap-6 text-md text-(--color-hero-nav-muted)">
                {document.createdAt && (
                  <span className="flex items-center gap-1.5">
                    <CalendarDays className="h-4 w-4" />
                    Joined:{" "}
                    {new Date(document.createdAt).toLocaleDateString("en-US", {
                      month: "long",
                      year: "numeric",
                    })}
                  </span>
                )}
                {document.profile?.location && (
                  <span className="flex items-center gap-1.5">
                    <MapPin className="h-4 w-4" />
                    {document.profile.location}
                  </span>
                )}
                <ProfileLinks links={toProfileLinks(document.profile?.links)} />
              </div>

              {/* Actions */}
              <div className="flex flex-wrap items-center gap-3">
                {document.profile?.email && (
                  <Link
                    href={`mailto:${document.profile.email}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-lg border border-(--color-hero-button-border) bg-(--color-hero-button-hover) px-5 py-2.5 text-md font-semibold text-white transition-colors hover:bg-(--color-hero-bg)"
                  >
                    Contact {document.name}
                    <ExternalLink className="h-4 w-4" />
                  </Link>
                )}
                {/* Admin-only; renders nothing for everyone else. */}
                <ImpersonateButton
                  userId={document.id}
                  userName={document.name}
                />
              </div>
            </div>
          </div>
        </HeroSection>
      </Hero>

      <Container>
        <Tabs defaultValue={defaultTab} className="w-full">
          <TabsList className="border-(--color-neutral300) border-l border-r border-b px-4 sm:px-8 lg:px-16 py-4 sm:py-6 lg:py-10">
            <TabsTrigger value="about" icon={<AppWindow className="h-4 w-4" />}>
              About
            </TabsTrigger>
            {!noRelatedContent && (
              <TabsTrigger
                value="content"
                icon={<LayoutGrid className="h-4 w-4" />}
              >
                Published Content
              </TabsTrigger>
            )}
          </TabsList>

          <TabsContent value="content">
            {templates.length > 0 && (
              <section className="border-(--color-neutral300) border-l border-r border-b px-4 sm:px-8 lg:px-16 py-6 sm:py-8 lg:py-10 pt-8 sm:pt-12 lg:pt-18">
                <h2 className="mb-6 sm:mb-10 lg:mb-14 text-[21px] font-semibold text-(--color-primary600)">
                  Templates
                </h2>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  {templates.map((template) => (
                    <ContentCard
                      key={template.documentId}
                      image={{
                        src: template.preview_image
                          ? cmsImageUrl(template.preview_image.url)
                          : "/template-fallback-preview.png",
                        alt: template.preview_image?.alternativeText || "",
                        size: "L",
                      }}
                      description={template.description ?? ""}
                      link={template.url_alias?.[0]?.url_path!}
                      badge="Template"
                      name={template.name!}
                      owner={template.owner!}
                      labels={template.labels!}
                    />
                  ))}
                </div>
              </section>
            )}

            {packages.length > 0 && (
              <section className="border-(--color-neutral300) border-l border-r border-b px-4 sm:px-8 lg:px-16 py-6 sm:py-8 lg:py-10 pt-8 sm:pt-12 lg:pt-18">
                <h2 className="mb-6 sm:mb-10 lg:mb-14 text-[21px] font-semibold text-(--color-primary600)">
                  Packages
                </h2>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  {packages.map((pkg) => (
                    <ContentCard
                      key={pkg.documentId}
                      image={{
                        src: pkg.icon
                          ? cmsImageUrl(pkg.icon.url)
                          : "/package-fallback-icon.png",
                        alt: pkg.icon?.alternativeText || "",
                        size: "S",
                      }}
                      description={pkg.description ?? ""}
                      link={pkg.url_alias?.[0]?.url_path!}
                      badge="Package"
                      name={pkg.name!}
                      owner={pkg.owner!}
                      labels={pkg.labels!}
                    />
                  ))}
                </div>
              </section>
            )}
            {skills.length > 0 && (
              <section className="border-(--color-neutral300) border-l border-r border-b px-4 sm:px-8 lg:px-16 py-6 sm:py-8 lg:py-10 pt-8 sm:pt-12 lg:pt-18">
                <h2 className="mb-6 sm:mb-10 lg:mb-14 text-[21px] font-semibold text-(--color-primary600)">
                  Skills
                </h2>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  {skills.map((skill) => (
                    <ContentCard
                      key={skill.documentId}
                      image={{
                        src: skill.icon
                          ? cmsImageUrl(skill.icon.url)
                          : "/package-fallback-icon.png",
                        alt: skill.icon?.alternativeText || "",
                        size: "S",
                      }}
                      description={skill.description ?? ""}
                      link={skill.url_alias?.[0]?.url_path!}
                      badge="Skill"
                      name={skill.name!}
                      owner={skill.owner!}
                      labels={skill.labels!}
                    />
                  ))}
                </div>
              </section>
            )}
          </TabsContent>

          <TabsContent
            value="about"
            className="overflow-hidden border-(--color-neutral300) border-l border-r border-b px-4 sm:px-8 lg:px-16 py-6 sm:py-8 lg:py-10 pt-8 sm:pt-12 lg:pt-18"
          >
            <h2 className="mb-6 sm:mb-10 lg:mb-14 text-[21px] font-semibold text-(--color-neutral900)">
              About {document.name}
            </h2>
            {document.profile?.readme ? (
              <Markdown markdown={document.profile.readme} />
            ) : (
              <p className="text-md text-(--color-neutral600)">
                No description provided.
              </p>
            )}
          </TabsContent>
        </Tabs>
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

export { UserTemplate };
