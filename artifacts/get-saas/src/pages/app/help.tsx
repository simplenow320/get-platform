import { Link } from "wouter";
import { AppLayout } from "@/components/layout/app-layout";
import {
  Accordion, AccordionContent, AccordionItem, AccordionTrigger,
} from "@/components/ui/accordion";
import { BRAND, tone, line, type, r, PageHeader, Card, PrimaryButton } from "@/lib/ui";

// Brand rule: this is inside the authenticated product UI. Do NOT render any
// get branding (logo, mascot, wordmark) here.

const BUILDER_STEPS: Array<{ title: string; body: React.ReactNode }> = [
  {
    title: "Create a project",
    body: "One project per client website. Give it the client's business name so it's easy to find.",
  },
  {
    title: "Pick what your client can change",
    body: (
      <>
        In the <strong>Content</strong> tab, add a field for each headline, photo, link or price your client
        should be able to edit. Give each one a clear name like "Hero headline". Everything else stays locked.
      </>
    ),
  },
  {
    title: "Connect the website",
    body: (
      <>
        Go to the <strong>Connect</strong> tab and copy the setup prompt. Paste it into your site's coding
        assistant, like Replit Agent. It adds one small script and tags the spots you picked. Publish the site,
        then click <strong>Verify install</strong>. If a field shows as missing, paste the prompt again and name
        the one it missed.
      </>
    ),
  },
  {
    title: "Invite your client",
    body: (
      <>
        In the <strong>Clients</strong> tab, add your client's email. They get a link, make a login, and only
        see the fields you picked.
      </>
    ),
  },
  {
    title: "Choose how edits go live",
    body: (
      <>
        By default, a client's save goes live right away. Want to check first? In the project's{" "}
        <strong>Settings</strong> tab, pick <strong>Require my approval</strong>. Their changes wait in{" "}
        <strong>Drafts</strong> until you approve them.
      </>
    ),
  },
];

const CLIENT_STEPS = [
  "Open the invite link from your email and create your login.",
  "Pick the website you want to update.",
  "Change the text, photo, link or price you need.",
  "Hit save. Your change goes live, or goes to your builder for a quick review.",
];

const FAQ: Array<{ q: string; a: React.ReactNode }> = [
  {
    q: "My site says the connection is blocked",
    a: "Some sites have a security rule (a Content Security Policy) that blocks outside scripts. Add this app's address to the connect-src rule on your site, publish, then click Verify install again.",
  },
  {
    q: "A change didn't show up on the live site",
    a: "Refresh the page on the site. If the project requires your approval, the change is waiting in Drafts until it's approved. Still missing? Click Verify install in the Connect tab to check the site is still connected.",
  },
  {
    q: "Can my client break the site?",
    a: "No. Clients can only change the fields you tagged. Layout, code and everything else stay locked.",
  },
  {
    q: "How many sites can I have?",
    a: (
      <>
        The free plan includes 1 site. Pro gives you unlimited sites. See <Link href="/app/billing">Plan &amp; billing</Link>.
      </>
    ),
  },
  {
    q: "Is get open source?",
    a: (
      <>
        Yes. The code is on{" "}
        <a href="https://github.com/simplenow320/get-platform" target="_blank" rel="noopener noreferrer">GitHub</a>.
        You can run your own copy, or use this hosted version and let us handle the servers.
      </>
    ),
  },
  {
    q: "I need help",
    a: (
      <>
        Email <a href="mailto:info@simplenow.co">info@simplenow.co</a> and tell us what you were trying to do.
      </>
    ),
  },
];

function StepNumber({ n }: { n: number }) {
  return (
    <span
      aria-hidden
      style={{
        flexShrink: 0, width: 28, height: 28, borderRadius: 999,
        background: BRAND.ink, color: BRAND.paper,
        display: "inline-flex", alignItems: "center", justifyContent: "center",
        fontSize: type.sm, fontWeight: 600,
      }}
    >
      {n}
    </span>
  );
}

export default function Help() {
  return (
    <AppLayout>
      <div style={{ maxWidth: 760, margin: "0 auto", padding: "44px clamp(20px, 4vw, 40px) 80px" }}>
        <PageHeader title="How it works" subtitle="Set up a client site in about 10 minutes." />

        <Card padded>
          <p style={{ fontSize: type.xs, fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase", color: tone[500], margin: 0 }}>
            For builders
          </p>
          <ol style={{ listStyle: "none", padding: 0, margin: "16px 0 0", display: "flex", flexDirection: "column", gap: 20 }}>
            {BUILDER_STEPS.map((s, i) => (
              <li key={s.title} style={{ display: "flex", gap: 14 }}>
                <StepNumber n={i + 1} />
                <div>
                  <p style={{ fontSize: type.md, fontWeight: 600, color: BRAND.ink, margin: "3px 0 4px" }}>{s.title}</p>
                  <p style={{ fontSize: type.base, color: tone[600], margin: 0, lineHeight: 1.6 }}>{s.body}</p>
                </div>
              </li>
            ))}
          </ol>
          <div style={{ marginTop: 24 }}>
            <Link href="/app/projects">
              <PrimaryButton>Go to my projects</PrimaryButton>
            </Link>
          </div>
        </Card>

        <Card padded style={{ marginTop: 16 }}>
          <p style={{ fontSize: type.xs, fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase", color: tone[500], margin: 0 }}>
            For your client
          </p>
          <p style={{ fontSize: type.base, color: tone[600], margin: "10px 0 14px", lineHeight: 1.6 }}>
            Send this to your client so they know what to expect.
          </p>
          <ol style={{ margin: 0, paddingLeft: 20, listStyle: "decimal", display: "flex", flexDirection: "column", gap: 8, color: tone[700], fontSize: type.base, lineHeight: 1.6 }}>
            {CLIENT_STEPS.map((s) => <li key={s}>{s}</li>)}
          </ol>
        </Card>

        <div style={{ marginTop: 32 }}>
          <p style={{ fontSize: type.lg, fontWeight: 600, color: BRAND.ink, margin: "0 0 8px" }}>Common questions</p>
          <div style={{ border: `1px solid ${line.faint}`, borderRadius: r.xl, background: BRAND.surface, padding: "0 20px" }}>
            <Accordion type="single" collapsible>
              {FAQ.map((f) => (
                <AccordionItem key={f.q} value={f.q}>
                  <AccordionTrigger style={{ fontSize: type.base, color: BRAND.ink, textAlign: "left" }}>{f.q}</AccordionTrigger>
                  <AccordionContent style={{ fontSize: type.base, color: tone[600], lineHeight: 1.6 }}>{f.a}</AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
