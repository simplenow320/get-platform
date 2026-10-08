# get

**Build the site. Let your client handle the small changes.**

I’ve built over 100 platforms for clients. After launch, the small requests keep coming: change a headline, replace an image, update a link. I built **get** to let clients make those routine updates themselves, without touching code—and to share that solution with the vibe-coding community.

## Who it’s for

- **Vibe coders and independent builders** who want to hand off routine website edits.
- **Non-technical clients** who want to update approved text, images, and links without learning to code.

The builder chooses what clients can edit. Clients cannot edit the rest of the site. Depending on the project settings, a saved change goes live immediately or waits for the builder’s approval.

## Try the hosted app

The easiest way to try get is at [get-builder.replit.app](https://get-builder.replit.app). You do not need to download or run this source code to use the hosted service.

## Simple setup for a client website

The initial connection is done by the person who built the website. It is not a one-click install yet.

1. Create a project in get and add the fields your client may change.
2. In the project’s **Connect** tab, download `get-scanner.js`.
3. Add that file to the website’s `public` folder.
4. Ask the website’s coding assistant: “Load `get-scanner.js` from my public folder on every page. Make only these get fields editable, matching their labels exactly: [paste the field labels]. Don’t change the site’s layout or other content.”
5. Restart or publish the website, then return to **Connect** and choose **Verify install**.
6. Invite the client. They can sign in to get, edit their fields, and save—no code required.

If the website has a Content Security Policy and the connection is blocked, the site builder may need to allow the get server address in its `connect-src` rule.

## What get can manage

- Headlines and longer text
- Images
- Links and button destinations
- Numbers, such as prices or statistics
- Client invitations and editing permissions
- Optional review before client edits go live

## For contributors

This repository contains the get web app and API. Running your own copy requires configuring supporting services such as the database, sign-in, email, and file storage. The hosted app is the simplest way to try get.

Bug reports and focused improvements are welcome. Please describe issues in plain language, especially if they make get harder for a non-technical client to use.

---

Built by Troy for the vibe-coding community.
