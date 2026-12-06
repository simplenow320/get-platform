# get

[![CI](https://github.com/simplenow320/get-platform/actions/workflows/ci.yml/badge.svg)](https://github.com/simplenow320/get-platform/actions/workflows/ci.yml)
[![License: AGPL v3](https://img.shields.io/badge/license-AGPL--3.0-blue.svg)](./LICENSE)
[![Embed script: MIT](https://img.shields.io/badge/embed%20script-MIT-green.svg)](./licenses/MIT.txt)

**Build the site. Let your client handle the small changes.**

I've built over 100 platforms for my own brands and for clients. After launch, the small requests never stop. Change a headline. Swap an image. Fix a link. I built **get** so clients can make those edits themselves, without touching code. Now it's open source for every vibe coder who's tired of being the help desk.

## Who it's for

- **Vibe coders and independent builders** who want to hand off routine website edits.
- **Non-technical clients** who want to update approved text, images and links without learning to code.

The builder picks what clients can edit. Clients can't touch anything else. A saved change goes live right away, or waits for the builder's approval. Your call, per project.

## Use the hosted app

The fastest way to use get is **[get-builder.replit.app](https://get-builder.replit.app)**. We run the servers, security, updates and backups. You build.

| | Free | Pro |
|---|---|---|
| Client sites | 1 | Unlimited |
| Clients and editors | Unlimited | Unlimited |
| Review queue and activity log | Yes | Yes |
| Hosting, updates, backups | Included | Included |

## Connect a client website

1. Create a project in get and add the fields your client may change.
2. In the project's **Connect** tab, download `get-scanner.js`.
3. Add that file to the website's `public` folder.
4. Ask the website's coding assistant: "Load `get-scanner.js` from my public folder on every page. Make only these get fields editable, matching their labels exactly: [paste the field labels]. Don't change the site's layout or other content."
5. Restart or publish the website, then go back to **Connect** and choose **Verify install**.
6. Invite your client. They sign in, edit their fields and save. No code.

If the website has a Content Security Policy and the connection is blocked, allow the get server address in its `connect-src` rule.

## What get can manage

- Headlines and longer text
- Images
- Links and button destinations
- Numbers, like prices or stats
- Client invites and editing permissions
- Optional review before client edits go live

## Run your own copy

You can self-host get for free. You'll need Node.js 24, pnpm 10 and PostgreSQL 16.

```bash
cp .env.example .env     # fill in the required values
pnpm install
pnpm --filter @workspace/db run push
pnpm run build
```

Leave the Stripe settings empty and billing stays off. Every feature is unlocked with no limits. Image uploads use Replit object storage today, so outside Replit everything works except uploads. See [`CONTRIBUTING.md`](./CONTRIBUTING.md).

## Contribute

Bug reports and focused improvements are welcome. Run `pnpm --filter @workspace/api-server test` before you open a pull request. Describe issues in plain language, especially anything that makes get harder for a non-technical client. Read [`CONTRIBUTING.md`](./CONTRIBUTING.md) first. Found a security problem? See [`SECURITY.md`](./SECURITY.md).

## License

- **The get platform** is licensed under the [GNU AGPL v3.0](./LICENSE). Use it, change it, self-host it. If you run a changed version for other people, share your source.
- **The embed script** that goes on client websites is [MIT](./licenses/MIT.txt), so adding get never puts your client's site under the AGPL.
- **The name and logo** are not covered. See [`TRADEMARKS.md`](./TRADEMARKS.md).
- **Need different terms?** Commercial licenses are available. Email info@simplenow.co.

Full details: [`LICENSING.md`](./LICENSING.md).

---

Built by Troy Evans for the vibe-coding community.
