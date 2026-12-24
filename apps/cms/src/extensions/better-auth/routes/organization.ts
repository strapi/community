export default {
  "content-api": {
    type: "content-api",
    routes: [
      {
        method: "GET",
        path: "/organizations",
        handler: "organization.find",
        config: {
          policies: [],
          prefix: "",
        },
      },
      {
        method: "GET",
        path: "/organizations/mine",
        handler: "organization.mine",
        config: {
          // Registered before `/organizations/:id` — otherwise that
          // route would match `mine` as an `:id` value first.
          auth: false,
          policies: ["plugin::better-auth.is-authenticated"],
          middlewares: [],
          prefix: "",
        },
      },
      {
        method: "GET",
        path: "/organizations/partners",
        handler: "organization.partners",
        config: {
          // Same as `/organizations/mine` — must stay registered before
          // `/organizations/:id`.
          auth: false,
          policies: ["plugin::better-auth.is-authenticated"],
          middlewares: [],
          prefix: "",
        },
      },
      {
        method: "GET",
        path: "/organizations/partner-applications",
        handler: "organization.partnerApplications",
        config: {
          // Same as `/organizations/mine` — must stay registered before
          // `/organizations/:id`.
          auth: false,
          policies: ["plugin::better-auth.is-authenticated"],
          middlewares: [],
          prefix: "",
        },
      },
      {
        method: "GET",
        path: "/organizations/:id",
        handler: "organization.findOne",
        config: {
          policies: [],
          prefix: "",
        },
      },
      {
        method: "GET",
        path: "/organizations/:id/related-content",
        handler: "organization.relatedContent",
        config: { policies: [], middlewares: [], prefix: "" },
      },
      {
        method: "GET",
        path: "/organizations/:id/members",
        handler: "organization.members",
        config: { policies: [], middlewares: [], prefix: "" },
      },
      {
        method: "GET",
        path: "/organizations/:id/partner-portal",
        handler: "organization.partnerPortal",
        config: {
          // Any member of the organization (owner, admin or member).
          auth: false,
          policies: [
            "plugin::better-auth.is-authenticated",
            "plugin::better-auth.is-organization-member",
          ],
          middlewares: [],
          prefix: "",
        },
      },
      {
        method: "GET",
        path: "/organizations/:id/partner-portal/resources/:slug",
        handler: "organization.partnerResource",
        config: {
          auth: false,
          policies: [
            "plugin::better-auth.is-authenticated",
            "plugin::better-auth.is-organization-member",
          ],
          middlewares: [],
          prefix: "",
        },
      },
      {
        method: "POST",
        path: "/organizations/:id/partner-application",
        handler: "organization.applyForPartnership",
        config: {
          auth: false,
          policies: [
            "plugin::better-auth.is-authenticated",
            "plugin::better-auth.is-organization-owner",
          ],
          middlewares: [],
          prefix: "",
        },
      },
      {
        method: "PUT",
        path: "/organizations/:id/profile",
        handler: "organization.updateProfile",
        config: {
          // Called directly from the browser with a better-auth session
          // cookie, not a Strapi API token, so the default
          // content-api-token check must be skipped in favor of our own
          // session- and role-based policies.
          auth: false,
          policies: [
            "plugin::better-auth.is-authenticated",
            "plugin::better-auth.is-organization-owner",
          ],
          middlewares: [],
          prefix: "",
        },
      },
      {
        method: "POST",
        path: "/organizations/logo",
        handler: "organization.uploadLogo",
        config: {
          auth: false,
          policies: ["plugin::better-auth.is-authenticated"],
          middlewares: [],
          prefix: "",
        },
      },
      {
        method: "DELETE",
        path: "/organizations/logo",
        handler: "organization.deleteLogo",
        config: {
          auth: false,
          policies: ["plugin::better-auth.is-authenticated"],
          middlewares: [],
          prefix: "",
        },
      },
    ],
  },
};
