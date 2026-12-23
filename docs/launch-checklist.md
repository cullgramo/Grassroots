# Launch checklist

Checked against the code, the live database settings and the built website on 23 December 2026.

| Item | Where it stands |
| --- | --- |
| CI/CD | Done. `checks.yml` on every pull request, `deploy-web.yml` on merge |
| Unit and regression tests | Done. App and collector tests run on every pull request |
| Smoke tests | Done. `collector/smoke.mjs`, on every pull request and after every publish |
| SEO and AEO | Done: sitemap, robots.txt, page titles, structured data. **To do: Google Search Console**, once the domain is chosen (`docs/seo.md`) |
| Alerting, uptime, performance | Done. Health check several times a day (GitHub often runs it late), including slow answers. **Optional: UptimeRobot** for a 5-minute alarm (`docs/health-check.md`) |
| Error tracking and logging | Done. `app_errors`, raised by the health check |
| Analytics | Partly. Fixture views, shares, directions and tickets are counted. Visitor numbers are not |
| Auth on every endpoint | Done. Row level security is on for every table. **To do: delete the unused `super-handler` function** in Supabase, an old copy of the Ticketmaster import |
| Rate limiting | Done for reports, claims, errors and sign-in. Known gap: a bot can inflate view and sponsor counts |
| Dependency audit | Done. `audit.yml` every Monday. **To do: turn on Dependabot alerts and security updates** (`docs/security-setup.md`, step 3) |
| Secrets out of the repository | Done. None found in the history; GitHub blocks new ones |
| Multiple devices, slow networks | **To do: the 10-minute phone check** (`docs/phone-check.md`). The app has time limits and an offline copy |
| Spend caps | Nothing to cap on Supabase's Free plan. Look again on moving to a paid plan |
| Database backup and tested restore | **Not done.** Put off by the owner in November. Accounts, claims and counts can't be recovered if lost |
| Rollback plan | Done. `docs/rollback.md` |
| Staging | Done. Each pull request that changes the app gets its own preview address. It shares the live database |
| Custom domain and SSL | SSL is on. **To do: choose the domain** |
| Email sign-in (SPF, DKIM, DMARC) | **To do with the domain** (`docs/accounts-setup.md`, step 4) |
| 404, crash, empty and loading pages | They work. The 404 and crash pages are still plain Expo ones |
| Accessibility | Partly. Pages now have titles. White on the light-theme green is 3.8 to 1 and should be 4.5; the star sits inside the fixture's own button |
| Privacy policy and terms | **Blocking.** Written, but hidden until `constants/legal.ts` has a contact email. A solicitor should confirm them |
| Cookie consent | Not needed: no advertising or tracking cookies. Look again if visitor analytics is added |
| Delete account and data | Done. More, Account |
| Email verification | Done by design: the emailed code proves the address. **To do: confirm a code arrives** with the final email sender |
| Password reset | Not needed: there are no passwords |
| AI items (evals, prompt injection, fallback, token limits) | Not needed: the app doesn't use an AI model |

Also before launch: hold the Athletics Ireland events again unless permission has arrived (`docs/permission-requests.md`).
