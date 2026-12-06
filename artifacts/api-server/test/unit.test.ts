// Unit tests for security-critical helpers. Run: pnpm --filter @workspace/api-server test
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

// The db module needs a connection string at import time. Nothing here
// touches the database, so a placeholder is enough.
process.env.DATABASE_URL ??= "postgresql://unused@localhost:5432/unused";

const { sanitizeUrl, sanitizeForFieldType, sanitizeRichContent, sanitizeContent } = await import(
  "../src/lib/sanitize"
);
const { verifyStripeSignature, encodeStripeParams, isProAccount } = await import("../src/lib/billing");

test("sanitizeUrl allows web, mail, phone and relative links", () => {
  assert.equal(sanitizeUrl("https://example.com/a?b=1"), "https://example.com/a?b=1");
  assert.equal(sanitizeUrl("http://example.com"), "http://example.com");
  assert.equal(sanitizeUrl("mailto:hi@example.com"), "mailto:hi@example.com");
  assert.equal(sanitizeUrl("tel:+15555555555"), "tel:+15555555555");
  assert.equal(sanitizeUrl("/pricing"), "/pricing");
  assert.equal(sanitizeUrl("#contact"), "#contact");
  assert.equal(sanitizeUrl("example.com/page"), "https://example.com/page");
});

test("sanitizeUrl blocks script and data URLs, including common bypasses", () => {
  for (const bad of [
    "javascript:alert(1)",
    "JavaScript:alert(1)",
    "  javascript:alert(1)",
    "java\tscript:alert(1)",
    "java\nscript:alert(1)",
    "vbscript:msgbox(1)",
    "data:text/html,<script>alert(1)</script>",
    "//evil.example.com",
    "file:///etc/passwd",
  ]) {
    assert.equal(sanitizeUrl(bad), "", `should block ${JSON.stringify(bad)}`);
  }
});

test("image URLs only allow http(s) and relative paths", () => {
  assert.equal(sanitizeUrl("https://cdn.example.com/a.png", "image"), "https://cdn.example.com/a.png");
  assert.equal(sanitizeUrl("/api/storage/objects/abc", "image"), "/api/storage/objects/abc");
  assert.equal(sanitizeUrl("mailto:x@y.z", "image"), "");
  assert.equal(sanitizeUrl("data:image/svg+xml,<svg onload=alert(1)>", "image"), "");
});

test("sanitizeForFieldType routes each type to the right sanitizer", () => {
  assert.equal(sanitizeForFieldType("javascript:alert(1)", "url"), "");
  assert.equal(sanitizeForFieldType("<b>hi</b>", "text"), "hi");
  assert.equal(sanitizeForFieldType("<b>hi</b>", "richtext"), "<b>hi</b>");
  assert.equal(sanitizeForFieldType("42", "number"), "42");
});

test("rich text keeps formatting and drops scripts and handlers", () => {
  const out = sanitizeRichContent('<p onclick="x()">Hi <script>bad()</script><a href="javascript:x()">l</a></p>');
  assert.ok(!out.includes("script"), out);
  assert.ok(!out.includes("onclick"), out);
  assert.ok(!out.includes("javascript:"), out);
  assert.ok(out.startsWith("<p>"), out);
  assert.equal(sanitizeContent("<img src=x onerror=alert(1)>Hi"), "Hi");
});

test("Stripe webhook signature: valid, wrong secret, stale, tampered", () => {
  const secret = "whsec_test";
  const body = Buffer.from(JSON.stringify({ id: "evt_1", type: "ping" }));
  const t = 1_700_000_000;
  const sig = crypto.createHmac("sha256", secret).update(`${t}.`).update(body).digest("hex");
  const header = `t=${t},v1=${sig}`;
  assert.equal(verifyStripeSignature(body, header, secret, 300, t + 10), true);
  assert.equal(verifyStripeSignature(body, header, "whsec_other", 300, t + 10), false);
  assert.equal(verifyStripeSignature(body, header, secret, 300, t + 3600), false);
  assert.equal(verifyStripeSignature(Buffer.from(body.toString() + " "), header, secret, 300, t + 10), false);
  assert.equal(verifyStripeSignature(body, undefined, secret), false);
  assert.equal(verifyStripeSignature(body, `t=${t},v1=zz`, secret, 300, t), false);
  // Stripe may send several v1 signatures during secret rotation.
  assert.equal(verifyStripeSignature(body, `t=${t},v1=${"0".repeat(64)},v1=${sig}`, secret, 300, t), true);
});

test("Stripe params encode nested objects and arrays", () => {
  const out = encodeStripeParams({
    mode: "subscription",
    line_items: [{ price: "price_1", quantity: 1 }],
    metadata: { a: "b c" },
    skip: undefined,
  });
  assert.equal(
    decodeURIComponent(out),
    "mode=subscription&line_items[0][price]=price_1&line_items[0][quantity]=1&metadata[a]=b c",
  );
});

test("Pro access rules", () => {
  assert.equal(isProAccount(undefined), false);
  assert.equal(isProAccount({ plan: "pro", subscriptionStatus: "active", compedPro: false }), true);
  assert.equal(isProAccount({ plan: "pro", subscriptionStatus: "past_due", compedPro: false }), true);
  assert.equal(isProAccount({ plan: "pro", subscriptionStatus: "canceled", compedPro: false }), false);
  assert.equal(isProAccount({ plan: "free", subscriptionStatus: null, compedPro: true }), true);
});
