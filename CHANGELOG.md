# Changelog

All notable changes to get. Versions follow [Semantic Versioning](https://semver.org/).

## [1.0.0] - Unreleased

First open-source release.

### Added
- Hosted plans: Free (1 site) and Pro (unlimited sites), billed through Stripe. Billing stays off unless Stripe keys are set, so self-hosted copies get everything.
- Plan & billing page, Stripe Checkout, customer portal, and a signed, idempotent webhook.
- Unit tests, an end-to-end test, and CI (typecheck, build, tests, dependency audit).
- Contributor docs: CONTRIBUTING, CODE_OF_CONDUCT, SECURITY, CLA, issue and PR templates.

### Changed
- License: the platform is now AGPL-3.0-only. The embed script stays MIT. See LICENSING.md.
- Dependencies updated. `pnpm audit --prod` reports zero known vulnerabilities (was 56).

### Security
- Link and image fields now accept only safe URLs (http, https, mailto, tel, and relative paths). Before, a client editor could save a `javascript:` link that the embed script would place on the live site.
- The embed script also refuses unsafe URLs before touching the page.
