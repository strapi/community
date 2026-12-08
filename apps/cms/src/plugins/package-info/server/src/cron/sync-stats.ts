import { getGitStars } from "../services/get-git-stars";
import { getPackageInfo } from "../services/get-package-info";
import { getReadme } from "../services/get-readme";
import { getSkillRepo } from "../services/get-skill-repo";

export async function syncStats(): Promise<{
  updated: number;
  failed: number;
}> {
  const [packages, templates, skills] = await Promise.all([
    strapi.documents("api::package.package").findMany({
      status: "published",
      fields: [
        "documentId",
        "package_location",
        "git_repository",
        "stars",
        "monthly_downloads",
      ],
      pagination: { pageSize: 500 },
    }),
    strapi.documents("api::template.template").findMany({
      status: "published",
      fields: [
        "documentId",
        "git_repository",
        "stars",
        "readme",
        "readme_auto_sync",
      ],
      pagination: { pageSize: 500 },
    }),
    strapi.documents("api::skill.skill").findMany({
      status: "published",
      fields: [
        "documentId",
        "git_repository",
        "stars",
        "readme",
        "readme_auto_sync",
        "skills",
      ],
      pagination: { pageSize: 500 },
    }),
  ]);

  let updated = 0;
  let failed = 0;

  for (const pkg of packages) {
    if (!pkg.package_location) continue;

    try {
      const info = await getPackageInfo(
        pkg.package_location,
        pkg.git_repository ?? undefined,
      );
      if (!info) continue;

      const patch: Record<string, unknown> = {};
      if (info.stars !== null && info.stars !== pkg.stars)
        patch.stars = info.stars;
      if (
        info.downloads?.monthly !== null &&
        info.downloads?.monthly !== pkg.monthly_downloads
      )
        patch.monthly_downloads = info.downloads?.monthly ?? null;

      if (Object.keys(patch).length === 0) continue;

      await strapi.documents("api::package.package").update({
        status: "published",
        documentId: pkg.documentId,
        data: patch,
      });

      updated++;
    } catch (err) {
      failed++;
      strapi.log.error(
        `[package-info] Failed to sync package ${pkg.package_location}: ${err}`,
      );
    }
  }

  for (const template of templates) {
    if (!template.git_repository) continue;

    try {
      const [stars, readme] = await Promise.all([
        getGitStars(template.git_repository),
        getReadme(template.git_repository),
      ]);

      const patch: Record<string, unknown> = {};
      if (stars !== null && stars !== template.stars) patch.stars = stars;
      // Owner opted out of readme auto-sync (see the "Submissions" edit
      // form) — stars still sync, readme does not. Syncing is the
      // default: treat `null` (templates that predate this field) the
      // same as `true`, not as opted out.
      if (
        template.readme_auto_sync !== false &&
        readme !== null &&
        readme !== template.readme
      )
        patch.readme = readme;

      if (Object.keys(patch).length === 0) continue;

      await strapi.documents("api::template.template").update({
        status: "published",
        documentId: template.documentId,
        data: patch,
      });

      updated++;
    } catch (err) {
      failed++;
      strapi.log.error(
        `[package-info] Failed to sync template ${template.git_repository}: ${err}`,
      );
    }
  }

  // Same as templates, plus the list of skills in the repo. The readme is
  // the SKILL.md of a single-skill repo, else the repo/folder README.
  for (const skill of skills) {
    if (!skill.git_repository) continue;

    try {
      const [stars, repo] = await Promise.all([
        getGitStars(skill.git_repository),
        getSkillRepo(skill.git_repository),
      ]);

      const patch: Record<string, unknown> = {};
      if (stars !== null && stars !== skill.stars) patch.stars = stars;
      // An empty result is more likely a moved repo or a bad API day than a
      // repo that dropped all its skills — keep the last known list.
      if (
        repo?.skills.length &&
        JSON.stringify(repo.skills) !== JSON.stringify(skill.skills)
      )
        patch.skills = repo.skills;
      if (
        skill.readme_auto_sync !== false &&
        repo?.readme &&
        repo.readme !== skill.readme
      )
        patch.readme = repo.readme;

      if (Object.keys(patch).length === 0) continue;

      await strapi.documents("api::skill.skill").update({
        status: "published",
        documentId: skill.documentId,
        data: patch,
      });

      updated++;
    } catch (err) {
      failed++;
      strapi.log.error(
        `[package-info] Failed to sync skill ${skill.git_repository}: ${err}`,
      );
    }
  }

  return { updated, failed };
}
