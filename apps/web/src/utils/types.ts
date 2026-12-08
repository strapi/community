import type { Modules } from "@strapi/types";

export type Owner = Modules.Documents.Document<
  "plugin::better-auth.user" | "plugin::better-auth.organization"
>;

export type RelatedContentItems = {
  packages: Modules.Documents.Result<
    "api::package.package",
    { populate: "*" }
  >[];
  templates: Modules.Documents.Result<
    "api::template.template",
    { populate: "*" }
  >[];
  skills?: Modules.Documents.Result<"api::skill.skill", { populate: "*" }>[];
};
