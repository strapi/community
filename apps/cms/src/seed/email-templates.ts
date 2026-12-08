import type { Core } from "@strapi/strapi";

type SeedTemplate = {
  key: string;
  subject: string;
  body: string;
  description: string;
};

/**
 * Email copy for the showcase/skill n8n workflows
 * (apps/automation/workflows/{showcase,skill}-*) and for
 * template-changes-requested, which look templates up
 * by `key` through the render-email sub-workflow. Variable names follow the
 * plugin/template emails (`package_name`, `author_name`, …), since the
 * workflows share that convention.
 */
const TEMPLATES: SeedTemplate[] = [
  {
    key: "template-changes-requested",
    subject: "Changes requested for your template: {{ package_name }}",
    description:
      "Sent by n8n when a reviewer requests changes on a template submission. Variables: package_name, author_name, reviewer_feedback.",
    body: `Hi {{ author_name }},

Thanks for submitting **{{ package_name }}** to the Strapi community marketplace. Before we can list it, the reviewer has asked for a few changes:

> {{ reviewer_feedback }}

Once you've addressed the feedback, update the repository and reply to this email — we'll re-review.

— The Strapi Community team`,
  },
  {
    key: "showcase-submission-received",
    subject: "We've received your showcase: {{ package_name }}",
    description:
      "Sent by n8n when a showcase is submitted. Variables: package_name, author_name.",
    body: `Hi {{ author_name }},

Thanks for submitting **{{ package_name }}** to the Strapi community showcase.

We've received your submission and it's now queued for review. You'll hear from us once a moderator has approved it or has questions.

— The Strapi Community team`,
  },
  {
    key: "showcase-approved",
    subject: "Your project is in the Strapi showcase: {{ package_name }}",
    description:
      "Sent by n8n when a showcase submission is approved and published. Variables: package_name, author_name, marketplace_link (full URL of the showcases listing).",
    body: `Hi {{ author_name }},

Good news — **{{ package_name }}** has been approved and is now featured in the Strapi community showcase.

See it here: {{ marketplace_link }}

Thanks for showing the community what you've built with Strapi.

— The Strapi Community team`,
  },
  {
    key: "showcase-declined",
    subject: "Update on your showcase submission: {{ package_name }}",
    description:
      "Sent by n8n when a showcase submission is declined. Variables: package_name, author_name, decline_reason.",
    body: `Hi {{ author_name }},

Thanks again for submitting **{{ package_name }}** to the Strapi community showcase.

After review we've decided not to feature this project at this time. Here's the specific feedback from the reviewer:

> {{ decline_reason }}

If you'd like to discuss the decision or address the points raised, reply to this email and we'll be in touch.

— The Strapi Community team`,
  },
  {
    key: "showcase-changes-requested",
    subject: "Changes requested for your showcase: {{ package_name }}",
    description:
      "Sent by n8n when a reviewer requests changes on a showcase submission. Variables: package_name, author_name, reviewer_feedback.",
    body: `Hi {{ author_name }},

Thanks for submitting **{{ package_name }}** to the Strapi community showcase. Before we can feature it, the reviewer has asked for a few changes:

> {{ reviewer_feedback }}

Once you've addressed the feedback, reply to this email and we'll take another look.

— The Strapi Community team`,
  },
  {
    key: "skill-submission-received",
    subject: "We've received your skill: {{ package_name }}",
    description:
      "Sent by n8n when a skill is submitted. Variables: package_name, author_name, git_repository.",
    body: `Hi {{ author_name }},

Thanks for submitting **{{ package_name }}** to the Strapi community marketplace.

We've received your submission ({{ git_repository }}) and it's now queued for review. You'll hear from us once a moderator has approved it or requested changes.

In the meantime, you can keep iterating on the repository. We list every skill we find in it (each SKILL.md with a name and description), on the default branch or in the folder you linked.

— The Strapi Community team`,
  },
  {
    key: "skill-approved",
    subject: "Your skill is live: {{ package_name }}",
    description:
      "Sent by n8n when a skill submission is approved and published. Variables: package_name, author_name, marketplace_link (full URL of the skill's marketplace page).",
    body: `Hi {{ author_name }},

Good news — **{{ package_name }}** has been approved and is now live on the Strapi community marketplace.

View your listing: {{ marketplace_link }}

Thanks for contributing to the ecosystem.

— The Strapi Community team`,
  },
  {
    key: "skill-changes-requested",
    subject: "Changes requested for your skill: {{ package_name }}",
    description:
      "Sent by n8n when a reviewer requests changes on a skill submission. Variables: package_name, author_name, reviewer_feedback.",
    body: `Hi {{ author_name }},

Thanks for submitting **{{ package_name }}** to the Strapi community marketplace. Before we can list it, the reviewer has asked for a few changes:

> {{ reviewer_feedback }}

Once you've addressed the feedback, update the repository and reply to this email — we'll re-review.

— The Strapi Community team`,
  },
  {
    key: "skill-declined",
    subject: "Update on your skill submission: {{ package_name }}",
    description:
      "Sent by n8n when a skill submission is declined. Variables: package_name, author_name, decline_reason.",
    body: `Hi {{ author_name }},

Thanks again for submitting **{{ package_name }}** to the Strapi community marketplace.

After review we've decided not to list this skill at this time. Here's the specific feedback from the reviewer:

> {{ decline_reason }}

If you'd like to discuss the decision or address the points raised, reply to this email and we'll be in touch.

— The Strapi Community team`,
  },
];

/**
 * Creates any of the templates above that don't exist yet, matched by
 * `key`. Existing records are never touched, so copy edited in the admin
 * panel survives restarts; delete a record to have it recreated.
 */
export async function seedEmailTemplates(strapi: Core.Strapi): Promise<void> {
  const existing = await strapi
    .documents("api::email-template.email-template")
    .findMany({
      filters: { key: { $in: TEMPLATES.map((t) => t.key) } },
      fields: ["key"],
      pagination: { pageSize: TEMPLATES.length },
    });
  const existingKeys = new Set(existing.map((t) => t.key));

  const missing = TEMPLATES.filter((t) => !existingKeys.has(t.key));
  for (const template of missing) {
    await strapi
      .documents("api::email-template.email-template")
      .create({ data: template });
  }

  if (missing.length > 0) {
    strapi.log.info(
      `[seed] Created email templates: ${missing.map((t) => t.key).join(", ")}`,
    );
  }
}
