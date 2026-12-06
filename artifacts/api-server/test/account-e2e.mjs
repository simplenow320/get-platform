// End-to-end checks for Settings (account routes) and the client-only billing flag.
// Usage: node test/account-e2e.mjs http://127.0.0.1:8080
const API = process.argv[2];
const ORIGIN = "http://localhost:9999";
let pass = 0, fail = 0;
const check = (name, cond, extra = "") => {
  if (cond) { pass++; console.log("PASS", name); }
  else { fail++; console.log("FAIL", name, extra); }
};

function client() {
  let cookie = "";
  return async (method, path, body) => {
    const r = await fetch(API + path, {
      method,
      headers: { "content-type": "application/json", origin: ORIGIN, ...(cookie ? { cookie } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const set = r.headers.get("set-cookie");
    if (set && set.startsWith("gs=")) cookie = set.split(";")[0];
    return { status: r.status, json: await r.json().catch(() => null) };
  };
}

const RUN = Date.now().toString(36);
const email = `acct_${RUN}@example.com`;
const PW1 = "First-Pass-123", PW2 = "Second-Pass-456";

// Builder with 0 sites: billing must be visible (not client-only).
const a = client();
let r = await a("POST", "/api/auth/signup", { email, password: PW1, name: "Acct Tester" });
check("signup", r.status === 200 || r.status === 201, JSON.stringify(r.json));
r = await a("GET", "/api/billing/status");
check("new builder is not client-only", r.json?.isClientOnly === false, JSON.stringify(r.json));

r = await a("GET", "/api/account");
check("account loads", r.status === 200 && r.json.email === email && r.json.hasPassword === true, JSON.stringify(r.json));

r = await a("PATCH", "/api/account/profile", { name: "  New Name  " });
check("rename trims and saves", r.status === 200 && r.json.name === "New Name", JSON.stringify(r.json));
r = await a("PATCH", "/api/account/profile", { name: "   " });
check("blank name rejected", r.status === 400);

// Second session for the same user, to prove other sessions get signed out.
const b = client();
r = await b("POST", "/api/auth/login", { email, password: PW1 });
check("second session logs in", r.status === 200);

r = await a("POST", "/api/account/password", { currentPassword: "wrong-password", newPassword: PW2 });
check("wrong current password rejected", r.status === 400);
r = await a("POST", "/api/account/password", { currentPassword: PW1, newPassword: "short" });
check("short new password rejected", r.status === 400);
r = await a("POST", "/api/account/password", { currentPassword: PW1, newPassword: PW2 });
check("password changed", r.status === 200 && r.json.ok === true, JSON.stringify(r.json));

r = await a("GET", "/api/account");
check("current session survives", r.status === 200);
r = await b("GET", "/api/account");
check("other session signed out", r.status === 401);

const c = client();
r = await c("POST", "/api/auth/login", { email, password: PW1 });
check("old password no longer works", r.status === 401 || r.status === 400);
r = await c("POST", "/api/auth/login", { email, password: PW2 });
check("new password works", r.status === 200);

const anon = client();
r = await anon("GET", "/api/account");
check("account requires login", r.status === 401);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
