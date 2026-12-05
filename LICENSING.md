# Licensing

get is open source. Different parts of this repository are under different licenses. This page explains which is which.

Copyright (C) 2026 Troy Evans. All rights reserved except as granted below.

## 1. The get platform: AGPL-3.0-only

Everything in this repository is licensed under the **GNU Affero General Public License, version 3 only** (see [`LICENSE`](./LICENSE)), except the parts listed in section 2.

That covers the web app, the API server, the database schema and the shared libraries.

In plain words:

- You can read, run, change and self-host get for free.
- If you change get and let other people use your changed version over a network (for example, as a hosted service), you must offer those users the complete source code of your version under the same license. This is section 13 of the AGPL.
- You cannot take this code, close it up, and sell it as your own hosted service.

## 2. The embed script: MIT

The browser script that builders add to client websites (served at `/api/public/scanner.js` and downloaded as `get-scanner.js`) is licensed under the **MIT License** (see [`licenses/MIT.txt`](./licenses/MIT.txt)).

Its source lives inside `artifacts/api-server/src/routes/public-content.ts`, in the `SCANNER_SCRIPT` constant, and every copy it serves begins with an MIT license header.

Why: client websites load this script. We want it to be clear that adding get to a website does **not** put that website's own code under the AGPL. Your client's site stays yours.

## 3. Your content and your sites

Text, images and other content that you or your clients enter into get belong to you. Websites that use get, and their code, are not covered by either license above.

## 4. The name and logo are not licensed

The license covers code only. It does **not** give you any right to use the name "get", the get logo, the mascot, or other brand assets. If you run a modified or self-hosted copy for other people, give it a different name. See [`TRADEMARKS.md`](./TRADEMARKS.md).

## 5. Commercial license

If the AGPL does not work for your company (for example, you want to ship a modified get inside a closed product), a commercial license is available. Email **info@simplenow.co**.

## 6. Contributions

Contributions are accepted under the terms in [`CLA.md`](./CLA.md). In short: you keep the copyright to your work, your contribution is released under the license of the part of the project it touches, and you grant the project the right to also offer it under other terms, including a commercial license.

## 7. Earlier releases

Commit `90c86fc` (October 8, 2026) was published under the MIT License. Anyone who received that exact version may keep using it under MIT. Every version after it is licensed as described on this page.

## 8. No warranty

get is provided "as is", without warranty of any kind. See sections 15 and 16 of the AGPL and the MIT license text for the full terms.

---

This page is a plain-language summary. If it ever conflicts with the license texts, the license texts control.
