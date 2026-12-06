// End-to-end test of get billing against a fake Stripe API.
// Needs the API server running with STRIPE_API_BASE=http://127.0.0.1:12111/v1,
// STRIPE_SECRET_KEY=sk_test_fake, STRIPE_PRICE_ID_PRO=price_pro.
// Usage: node test/billing-e2e.mjs <apiBase> <webhookSecret>
import http from "node:http";
import crypto from "node:crypto";

const API = process.argv[2];
const WHSEC = process.argv[3];
const ORIGIN = "http://localhost:9999";
let pass = 0, fail = 0;
const check = (name, cond, extra = "") => {
  if (cond) { pass++; console.log("PASS", name); }
  else { fail++; console.log("FAIL", name, extra); }
};

// ── Fake Stripe ────────────────────────────────────────────────────────────
const subs = {};
const calls = [];
const RUN = Date.now().toString(36);
const CUS = `cus_${RUN}`;
const S1 = `sub_1_${RUN}`;
const S2 = `sub_2_${RUN}`;
const fake = http.createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    calls.push({ method: req.method, url: req.url, body, auth: req.headers.authorization, ver: req.headers["stripe-version"], idem: req.headers["idempotency-key"] });
    const send = (code, obj) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(obj)); };
    const u = req.url.split("?")[0];
    if (u === "/v1/customers" && req.method === "POST") return send(200, { id: CUS });
    if (u === "/v1/checkout/sessions") {
      const p = new URLSearchParams(body);
      if (p.get("customer") !== CUS) return send(400, { error: { message: "No such customer", code: "resource_missing", param: "customer" } });
      return send(200, { id: "cs_1", url: "https://checkout.stripe.test/cs_1", _params: Object.fromEntries(p) });
    }
    if (u === "/v1/billing_portal/sessions") return send(200, { url: "https://billing.stripe.test/p_1" });
    if (u.startsWith("/v1/prices/")) return send(200, { id: "price_pro", unit_amount: 1900, currency: "usd", recurring: { interval: "month" } });
    if (u.startsWith("/v1/subscriptions/")) {
      const id = decodeURIComponent(u.split("/").pop());
      const s = subs[id];
      return s ? send(200, s) : send(404, { error: { message: "No such subscription", code: "resource_missing" } });
    }
    send(404, { error: { message: "not mocked " + u } });
  });
});
await new Promise((r) => fake.listen(12111, r));

// ── Helpers ────────────────────────────────────────────────────────────────
let cookie = "";
async function api(method, path, body, headers = {}) {
  const r = await fetch(API + path, {
    method,
    headers: { "content-type": "application/json", origin: ORIGIN, ...(cookie ? { cookie } : {}), ...headers },
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });
  const set = r.headers.get("set-cookie");
  if (set && set.startsWith("gs=")) cookie = set.split(";")[0];
  let json = null; try { json = await r.json(); } catch {}
  return { status: r.status, json };
}
function signed(payload, secret = WHSEC, t = Math.floor(Date.now() / 1000)) {
  const raw = JSON.stringify(payload);
  const sig = crypto.createHmac("sha256", secret).update(`${t}.${raw}`).digest("hex");
  return { raw, header: `t=${t},v1=${sig}` };
}
async function webhook(payload, secret) {
  const { raw, header } = signed(payload, secret);
  const r = await fetch(API + "/api/billing/webhook", {
    method: "POST", headers: { "content-type": "application/json", "stripe-signature": header }, body: raw,
  });
  return { status: r.status, json: await r.json().catch(() => null) };
}

// ── Flow ───────────────────────────────────────────────────────────────────
const email = `t${Date.now()}@example.com`;
let r = await api("POST", "/api/auth/signup", { email, password: "Sup3r-Secret-Pass!", name: "Test Builder" });
check("signup", r.status === 201 || r.status === 200, JSON.stringify(r));

r = await api("GET", "/api/billing/status");
check("status free", r.json?.billingEnabled === true && r.json?.plan === "free" && r.json?.projectLimit === 1, JSON.stringify(r.json));
check("price display", r.json?.price?.amount === 1900 && r.json?.price?.currency === "usd", JSON.stringify(r.json?.price));

r = await api("POST", "/api/projects", { name: "Site one" });
check("first project allowed", r.status === 201, JSON.stringify(r));
r = await api("POST", "/api/projects", { name: "Site two" });
check("second project blocked 402", r.status === 402 && r.json?.code === "plan_limit", JSON.stringify(r));

r = await api("POST", "/api/billing/portal");
check("portal before customer → 400", r.status === 400, JSON.stringify(r));

r = await api("POST", "/api/billing/checkout");
check("checkout returns url", r.status === 200 && r.json?.url === "https://checkout.stripe.test/cs_1", JSON.stringify(r));
const cs = calls.find((c) => c.url === "/v1/checkout/sessions");
const csp = new URLSearchParams(cs?.body ?? "");
check("checkout params", csp.get("mode") === "subscription" && csp.get("line_items[0][price]") === "price_pro" && csp.get("success_url") === `${ORIGIN}/app/billing?checkout=success`, cs?.body);
check("stripe auth + version headers", cs?.auth === "Bearer sk_test_fake" && cs?.ver === "2024-06-20");
const userId = csp.get("client_reference_id");
check("customer idempotency key", calls.find((c) => c.url === "/v1/customers")?.idem === `get-customer-${userId}`);

// Webhook: bad signature, stale timestamp, missing header
check("bad signature 400", (await webhook({ id: "evt_x", type: "ping" }, "whsec_wrong")).status === 400);
{
  const { raw, header } = signed({ id: "evt_old", type: "ping" }, WHSEC, Math.floor(Date.now() / 1000) - 3600);
  const s = (await fetch(API + "/api/billing/webhook", { method: "POST", headers: { "content-type": "application/json", "stripe-signature": header }, body: raw })).status;
  check("stale timestamp 400", s === 400);
}
check("no signature 400", (await fetch(API + "/api/billing/webhook", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" })).status === 400);

// Subscribe
const periodEnd = Math.floor(Date.now() / 1000) + 30 * 86400;
subs[S1] = { id: S1, customer: CUS, status: "active", cancel_at_period_end: false, items: { data: [{ price: { id: "price_pro" }, current_period_end: periodEnd }] }, metadata: { get_user_id: userId } };
const evt = { id: `evt_1_${RUN}`, type: "checkout.session.completed", data: { object: { client_reference_id: userId, customer: CUS, subscription: S1 } } };
r = await webhook(evt);
check("checkout webhook 200", r.status === 200 && r.json?.received === true, JSON.stringify(r));
r = await webhook(evt);
check("duplicate webhook ignored", r.status === 200 && r.json?.duplicate === true, JSON.stringify(r));

r = await api("GET", "/api/billing/status");
check("status pro", r.json?.plan === "pro" && r.json?.projectLimit === null && r.json?.canManage === true, JSON.stringify(r.json));
check("period end from item (newer API shape)", r.json?.currentPeriodEnd === new Date(periodEnd * 1000).toISOString(), r.json?.currentPeriodEnd);

r = await api("POST", "/api/projects", { name: "Site two" });
check("pro can add second project", r.status === 201, JSON.stringify(r));
r = await api("POST", "/api/billing/checkout");
check("checkout while pro → 409", r.status === 409, JSON.stringify(r));
r = await api("POST", "/api/billing/portal");
check("portal url", r.status === 200 && r.json?.url?.startsWith("https://billing.stripe.test"), JSON.stringify(r));

// past_due keeps access
subs[S1] = { ...subs[S1], status: "past_due" };
await webhook({ id: `evt_2_${RUN}`, type: "invoice.payment_failed", data: { object: { subscription: S1 } } });
r = await api("GET", "/api/billing/status");
check("past_due keeps pro", r.json?.plan === "pro" && r.json?.subscriptionStatus === "past_due", JSON.stringify(r.json));

// newer invoice shape (parent.subscription_details)
subs[S1] = { ...subs[S1], status: "active" };
await webhook({ id: `evt_2b_${RUN}`, type: "invoice.paid", data: { object: { parent: { subscription_details: { subscription: S1 } } } } });
r = await api("GET", "/api/billing/status");
check("invoice.paid new shape syncs", r.json?.subscriptionStatus === "active", JSON.stringify(r.json));

// cancel
subs[S1] = { ...subs[S1], status: "canceled" };
await webhook({ id: `evt_3_${RUN}`, type: "customer.subscription.deleted", data: { object: { id: S1 } } });
r = await api("GET", "/api/billing/status");
check("canceled → free", r.json?.plan === "free" && r.json?.projectLimit === 1, JSON.stringify(r.json));
r = await api("POST", "/api/projects", { name: "Site three" });
check("free again: blocked", r.status === 402, JSON.stringify(r));

// resubscribe with new sub, then a late event for the old canceled sub must not downgrade
subs[S2] = { ...subs[S1], id: S2, status: "active" };
await webhook({ id: `evt_4_${RUN}`, type: "customer.subscription.created", data: { object: { id: S2 } } });
await webhook({ id: `evt_5_${RUN}`, type: "customer.subscription.updated", data: { object: { id: S1 } } });
r = await api("GET", "/api/billing/status");
check("stale old-sub event doesn't downgrade", r.json?.plan === "pro", JSON.stringify(r.json));

// a different price on the sub is not Pro
subs[S2] = { ...subs[S2], items: { data: [{ price: { id: "price_other" } }] } };
await webhook({ id: `evt_6_${RUN}`, type: "customer.subscription.updated", data: { object: { id: S2 } } });
r = await api("GET", "/api/billing/status");
check("non-pro price → free", r.json?.plan === "free", JSON.stringify(r.json));

// unauthenticated
cookie = "";
check("status requires auth", (await api("GET", "/api/billing/status")).status === 401);

// Embed script: ships the MIT header and is valid JavaScript.
{
  const r = await fetch(API + "/api/public/scanner.js");
  const js = await r.text();
  check("scanner served", r.status === 200 && js.length > 1000);
  check("scanner MIT header first", js.trimStart().startsWith("/*! get embed script | MIT License"));
  let parses = true;
  try { new Function(js); } catch (e) { parses = false; console.log(e.message); }
  check("scanner parses", parses);
  check("scanner guards unsafe URLs", js.includes("function safeUrl("));
}

console.log(`\n${pass} passed, ${fail} failed`);
fake.close();
process.exit(fail ? 1 : 0);
