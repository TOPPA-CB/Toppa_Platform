# @toppa/integrations

Every outside service Toppa talks to, one subpath each, all server-only (importing one from
browser code fails the build). Apps import only the subpath they need, so a Monday outage
can't break Stripe, and `apps/site` can't import any of them (lint rule).

| Import                          | Service                         | Status   |
| ------------------------------- | ------------------------------- | -------- |
| `@toppa/integrations/bunny`     | Bunny Stream + Storage          | contract |
| `@toppa/integrations/stripe`    | Stripe Checkout + webhooks      | contract |
| `@toppa/integrations/monday`    | Monday.com (bookings, ops)      | contract |
| `@toppa/integrations/ligr`      | LIGR live graphics / scoring    | contract |
| `@toppa/integrations/deputy`    | Deputy rosters                  | contract |

"Contract" = types and the function signatures callers rely on; real clients arrive in the
stage that needs them. Keys come from the environment only, never from code.
