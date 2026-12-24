# Partner applications

Lets an organization's owner or admin apply to the partner program on the Hub
(`/submit/partner`), and opens the partner portal once the application is
approved in HubSpot.

1. **Apply.** The CMS sends the answers to HubSpot's existing partner form, so
   the workflow behind it runs as it does for the form on strapi.io. The
   organization becomes `pending`. Nothing is unlocked.
2. **Decide.** The Partner Manager sets **Partner application status** on the
   HubSpot company to `approved` or `declined`.
3. **Sync.** Every 15 minutes the CMS reads that company back and sets
   `partner` and `partner_level` on the organization. It never writes to
   HubSpot.

HubSpot sets the level `Registered` as soon as someone applies, so a level
without an approval never opens the portal. The level `Inactive`, or
`declined`, closes it again.

## Linking to a HubSpot company

The applicant's verified email finds their HubSpot contact, and the company
whose domain matches that email is linked through `hubspot_company_id`. If no
single company matches (a Gmail address, a duplicate company), or that company
is already linked to another organization, the application stays `pending` and
the log says so. Set `hubspot_company_id` by hand to link it.

Partners that were flagged by hand are left alone until they get a
`hubspot_company_id`.

## Setup

| Variable | Secret | Without it |
| --- | --- | --- |
| `HUBSPOT_PORTAL_ID` | No | The form and its links stay hidden. |
| `HUBSPOT_PARTNER_FORM_ID` | No | The form and its links stay hidden. |
| `HUBSPOT_SERVICE_KEY` | Yes | The sync doesn't run. |

The service key needs `crm.objects.contacts.read` and
`crm.objects.companies.read`, nothing else.

HubSpot needs one company property, `partner_application_status`: a dropdown
with the internal values `pending`, `approved` and `declined`.

The form's options are copied in
`apps/web/src/features/partner-application/lib/options.ts`. When an option or
a required field changes in HubSpot, change it there and in `rules.ts` too, or
HubSpot rejects the application.
