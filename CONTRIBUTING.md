# Contributing to get

get helps builders hand routine website edits to their clients. Every change should make that easier for a builder or a non-technical client.

Please read our [Code of Conduct](./CODE_OF_CONDUCT.md).

## Before you start

- **Small fixes** (typos, clear bugs): open a pull request.
- **Bigger changes** (new features, new dependencies, schema changes): open an issue first so we can agree on the shape before you spend time on it.
- **Security problems**: do not open a public issue. See [`SECURITY.md`](./SECURITY.md).

## Run it locally

You need Node.js 24, pnpm 10 and PostgreSQL 16.

```bash
cp .env.example .env        # fill in DATABASE_URL at minimum
pnpm install
pnpm --filter @workspace/db run push     # create tables
pnpm run typecheck
```

Then start the API server and the web app (see `artifacts/api-server` and `artifacts/get-saas`).

File uploads use Replit object storage today. Outside Replit, everything except image uploads works. An S3-compatible storage adapter is a welcome contribution.

## Rules for pull requests

1. Keep each pull request focused on one change.
2. `pnpm run typecheck` and `pnpm --filter @workspace/api-server test` must pass. CI runs both, plus a build, an end-to-end test and a dependency audit.
3. Do not weaken security controls (auth, RBAC, CSRF origin checks, SSRF guards, sanitizing). If you think one is wrong, open an issue.
4. Write user-facing text in plain language. Our clients are not developers.
5. Sign off every commit with `git commit -s`.
6. Check the CLA box in the pull request template.

## License of your contribution

By contributing you agree to the [Contributor License Agreement](./CLA.md). Your work is released under the license of the part of the project it touches (see [`LICENSING.md`](./LICENSING.md)), and the project may also offer it under other terms, including a commercial license. You keep your copyright.
