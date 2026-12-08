import type { UID } from "@strapi/strapi";
import { extractContentTypeName } from "./content-type-name";
import { getSubmissionType, SUBMISSION_TYPES } from "./submission-types";

export type OwnerType =
  | "plugin::better-auth.user"
  | "plugin::better-auth.organization";

/**
 * Finds the raw ids of every entry of `uid` whose polymorphic `owner`
 * (`owner_type`/`owner_id` — a `morphToOne`, which Strapi's own query/document
 * services can't filter on directly) points at `ownerId`/`ownerType`. Shared
 * by the org/user services' own `getRelatedContent` and the cascade-delete
 * helpers below, so the raw lookup only lives in one place.
 */
export async function findOwnedContentIds(
  uid: UID.ContentType,
  ownerId: string | number,
  ownerType: OwnerType,
): Promise<number[]> {
  const contentTypeName = extractContentTypeName(uid);

  const rows: { id: number }[] = await strapi.db
    .connection(`${contentTypeName}s`)
    .select("id")
    .where({ owner_id: ownerId, owner_type: ownerType });

  return rows.map((row) => row.id);
}

/**
 * Finds the `owner_id`/`owner_type` of a single entry by `documentId` — the
 * single-entry counterpart to `findOwnedContentIds` above, for callers that
 * already know which document they mean (the `is-content-owner` policy) and
 * just need to find out *what kind* of owner it has, since a populated
 * `owner` relation doesn't say which concrete type it resolved to.
 *
 * A draftAndPublish document can have both a draft and a published row;
 * they're kept in sync on transfer (`submissions.transferOwnership`) and
 * whenever the draft is republished after an edit, but prefer the
 * published row here regardless — it's the live, authoritative owner for
 * anyone still mid-edit on a stale draft.
 */
export async function findContentOwner(
  uid: UID.ContentType,
  documentId: string,
): Promise<{ id: number; type: OwnerType } | null> {
  const contentTypeName = extractContentTypeName(uid);

  const rows: {
    owner_id: number;
    owner_type: OwnerType;
    published_at: string | null;
  }[] = await strapi.db
    .connection(`${contentTypeName}s`)
    .select("owner_id", "owner_type", "published_at")
    .where({ document_id: documentId });

  const row = rows.find((r) => r.published_at !== null) ?? rows[0];
  if (!row?.owner_id) return null;
  return { id: row.owner_id, type: row.owner_type };
}

/** Deletes a media file (looked up by id) via the upload plugin, if it exists. */
async function deleteMediaById(id: number) {
  const file = await strapi.db
    .query("plugin::upload.file")
    .findOne({ where: { id } });
  if (file) await strapi.plugin("upload").service("upload").remove(file);
}

/**
 * Deletes one submitted entry (package/template/showcase/skill), along with
 * what would otherwise be left orphaned once it's gone: its business review,
 * security reviews and `url_alias` redirect entries (where the content type
 * has them), and its image. Shared by the bulk `deleteOwnedContent` cascade
 * below and the single-entry "delete my submission" action
 * (`extensions/better-auth/services/submissions.ts`).
 */
export async function deleteSingleOwnedEntry(
  uid: UID.ContentType,
  documentId: string,
) {
  const type = getSubmissionType(uid);

  // The document service is generic over `UID.ContentType`, so populate
  // keys don't narrow here — the registry guarantees which exist.
  const documents = strapi.documents(uid) as unknown as {
    findOne: (
      params: Record<string, unknown>,
    ) => Promise<Record<string, unknown> | null>;
    delete: (params: { documentId: string }) => Promise<unknown>;
  };

  const entry = (await documents.findOne({
    documentId,
    fields: ["documentId"],
    populate: {
      [type.imageField]: { fields: ["id"] },
      business_review: { fields: ["documentId"] },
      ...(type.hasSecurityReviews && {
        security_reviews: { fields: ["documentId"] },
      }),
      ...(type.hasUrlAlias && { url_alias: { fields: ["documentId"] } }),
    },
  })) as {
    documentId: string;
    business_review?: { documentId: string } | null;
    security_reviews?: { documentId: string }[] | null;
    url_alias?: { documentId: string }[] | null;
    [field: string]: unknown;
  } | null;
  if (!entry) return;

  if (entry.business_review) {
    await strapi
      .documents("plugin::moderation.business-review")
      .delete({ documentId: entry.business_review.documentId });
  }

  for (const review of entry.security_reviews ?? []) {
    await strapi
      .documents("plugin::moderation.security-review")
      .delete({ documentId: review.documentId });
  }

  for (const alias of entry.url_alias ?? []) {
    await strapi
      .documents("plugin::webtools.url-alias")
      .delete({ documentId: alias.documentId });
  }

  const image = entry[type.imageField] as { id: number } | null | undefined;
  if (image) await deleteMediaById(image.id);

  await documents.delete({ documentId: entry.documentId });
}

/**
 * Deletes every package/template/showcase/skill owned by a user or
 * organization, along with everything that would otherwise be left
 * orphaned once the entry itself is gone (see `deleteSingleOwnedEntry`).
 * Used by both `cascadeDeleteOrganization` and `cascadeDeleteUser`.
 */
export async function deleteOwnedContent({
  ownerId,
  ownerType,
}: {
  ownerId: string | number;
  ownerType: OwnerType;
}) {
  for (const { uid } of SUBMISSION_TYPES) {
    const ids = await findOwnedContentIds(uid, ownerId, ownerType);
    if (!ids.length) continue;

    const entries = await strapi.documents(uid).findMany({
      filters: { id: { $in: ids } },
      fields: ["documentId"],
    });

    for (const entry of entries) {
      await deleteSingleOwnedEntry(uid, entry.documentId);
    }
  }
}

/**
 * Deletes the `api::profile.profile` linked to a user (if any), their
 * avatar file, and their `url_alias` redirect entries. The avatar isn't a
 * `media` attribute — like `deleteOwnedFile` (`utils/index.ts`) already
 * relies on, it's tracked only by URL (`user.image`), looked up by that URL
 * on `plugin::upload.file`.
 */
export async function deleteUserProfileAndAvatar(userId: string | number) {
  const [user] = await strapi.documents("plugin::better-auth.user").findMany({
    filters: { id: userId },
    fields: ["documentId", "image"],
    populate: {
      profile: { fields: ["documentId"] },
      url_alias: { fields: ["documentId"] },
    },
  });
  if (!user) return;

  if (user.profile) {
    await strapi
      .documents("api::profile.profile")
      .delete({ documentId: user.profile.documentId });
  }

  for (const alias of user.url_alias ?? []) {
    await strapi
      .documents("plugin::webtools.url-alias")
      .delete({ documentId: alias.documentId });
  }

  if (user.image) {
    const file = await strapi.db
      .query("plugin::upload.file")
      .findOne({ where: { url: user.image } });
    if (file) await strapi.plugin("upload").service("upload").remove(file);
  }
}

/** Same as `deleteUserProfileAndAvatar`, for organizations (`logo` instead of `image`). */
export async function deleteOrganizationProfileAndLogo(
  organizationId: string | number,
) {
  const [organization] = await strapi
    .documents("plugin::better-auth.organization")
    .findMany({
      filters: { id: organizationId },
      fields: ["documentId", "logo"],
      populate: {
        profile: { fields: ["documentId"] },
        url_alias: { fields: ["documentId"] },
      },
    });
  if (!organization) return;

  if (organization.profile) {
    await strapi
      .documents("api::profile.profile")
      .delete({ documentId: organization.profile.documentId });
  }

  for (const alias of organization.url_alias ?? []) {
    await strapi
      .documents("plugin::webtools.url-alias")
      .delete({ documentId: alias.documentId });
  }

  if (organization.logo) {
    const file = await strapi.db
      .query("plugin::upload.file")
      .findOne({ where: { url: organization.logo } });
    if (file) await strapi.plugin("upload").service("upload").remove(file);
  }
}

/**
 * Removes `userId` from the `maintainers` list of any package/template/skill they
 * don't own but still maintain — content itself is left untouched. Uses the
 * lower-level `strapi.db.query` (rather than the document service) since it
 * takes plain relation ids directly, mirroring `relinkOrganizationLogo`'s
 * own relation-array update in `lib/auth.ts`.
 */
async function stripMaintainer(userId: string | number) {
  for (const { uid, hasMaintainers } of SUBMISSION_TYPES) {
    if (!hasMaintainers) continue;
    const entries: { id: number }[] = await strapi.db.query(uid).findMany({
      where: { maintainers: { id: userId } },
      select: ["id"],
    });

    for (const entry of entries) {
      await strapi.db.query(uid).update({
        where: { id: entry.id },
        data: { maintainers: { disconnect: [{ id: userId }] } },
      });
    }
  }
}

/**
 * Cascade-deletes everything an organization owns, ahead of the org itself
 * being deleted — hooked into `organizationHooks.beforeDeleteOrganization`
 * in `lib/auth.ts`. Deliberately does NOT delete the org's own `member`,
 * `invitation`, or `organization` rows: better-auth's own
 * `deleteOrganization` adapter method already does that immediately after
 * this hook runs (see `better-auth/plugins/organization/adapter.mjs`).
 */
export async function cascadeDeleteOrganization(
  organizationId: string | number,
) {
  await deleteOwnedContent({
    ownerId: organizationId,
    ownerType: "plugin::better-auth.organization",
  });

  await deleteOrganizationProfileAndLogo(organizationId);
}

/**
 * Cascade-deletes everything a user owns, ahead of the user itself being
 * deleted — hooked into `user.deleteUser.beforeDelete` in `lib/auth.ts`.
 * Unlike org deletion, better-auth's own `deleteUser` never touches
 * `member`/`invitation` rows at all, so this handles organization
 * membership itself too: any org the user owns is fully cascade-deleted
 * (its other members lose it — a deliberate product decision, no
 * ownership auto-transfer); any org they're just a member/admin of just
 * has their membership removed.
 */
export async function cascadeDeleteUser(userId: string | number) {
  await deleteOwnedContent({
    ownerId: userId,
    ownerType: "plugin::better-auth.user",
  });

  await deleteUserProfileAndAvatar(userId);

  const memberships = await strapi
    .documents("plugin::better-auth.member")
    .findMany({
      filters: { userId },
      fields: ["documentId", "organizationId", "role"],
    });

  for (const membership of memberships) {
    if (membership.role !== "owner") {
      await strapi
        .documents("plugin::better-auth.member")
        .delete({ documentId: membership.documentId });
      continue;
    }

    // Sole/co-owner leaving via account deletion — cascade-delete the
    // whole organization, replicating better-auth's own
    // `deleteOrganization` cleanup (member + invitation rows, then the
    // organization itself) since that endpoint is bypassed on this path.
    await cascadeDeleteOrganization(membership.organizationId);

    const [remainingMembers, invitations, [organization]] = await Promise.all([
      strapi.documents("plugin::better-auth.member").findMany({
        filters: { organizationId: membership.organizationId },
        fields: ["documentId"],
      }),
      strapi.documents("plugin::better-auth.invitation").findMany({
        filters: { organizationId: membership.organizationId },
        fields: ["documentId"],
      }),
      strapi.documents("plugin::better-auth.organization").findMany({
        filters: { id: membership.organizationId },
        fields: ["documentId"],
      }),
    ]);

    for (const member of remainingMembers) {
      await strapi
        .documents("plugin::better-auth.member")
        .delete({ documentId: member.documentId });
    }
    for (const invitation of invitations) {
      await strapi
        .documents("plugin::better-auth.invitation")
        .delete({ documentId: invitation.documentId });
    }
    if (organization) {
      await strapi
        .documents("plugin::better-auth.organization")
        .delete({ documentId: organization.documentId });
    }
  }

  await stripMaintainer(userId);
}
