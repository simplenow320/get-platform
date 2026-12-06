import { useEffect, useState } from "react";
import { Link } from "wouter";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AppLayout } from "@/components/layout/app-layout";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { useBillingStatus } from "@/hooks/use-billing";
import {
  BRAND, tone, line, type, r, inputStyle,
  PageHeader, Card, PrimaryButton, SecondaryButton, Field, PasswordInput,
} from "@/lib/ui";

// Brand rule: this is inside the authenticated product UI. Do NOT render any
// get branding (logo, mascot, wordmark) here.

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

interface Account {
  name: string;
  email: string;
  hasPassword: boolean;
  createdAt: string;
}

async function send(path: string, method: "PATCH" | "POST", body: unknown) {
  const r = await fetch(`${BASE}${path}`, {
    method,
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(json.error ?? "Something went wrong. Please try again.");
  return json;
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p style={{ fontSize: type.md, fontWeight: 600, color: BRAND.ink, margin: "0 0 16px" }}>{children}</p>
  );
}

export default function Settings() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: billing } = useBillingStatus();
  const { data: account, isLoading } = useQuery<Account>({
    queryKey: ["account"],
    queryFn: async () => {
      const r = await fetch(`${BASE}/api/account`, { credentials: "include" });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    },
  });

  const [name, setName] = useState("");
  const [savingName, setSavingName] = useState(false);
  useEffect(() => { if (account) setName(account.name); }, [account]);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [savingPw, setSavingPw] = useState(false);

  const saveName = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingName(true);
    try {
      await send("/api/account/profile", "PATCH", { name });
      queryClient.invalidateQueries({ queryKey: ["account"] });
      queryClient.invalidateQueries({ queryKey: ["/api/auth/me"] });
      toast({ title: "Name saved" });
    } catch (err) {
      toast({ variant: "destructive", title: "Couldn't save", description: (err as Error).message });
    } finally {
      setSavingName(false);
    }
  };

  const savePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirm) {
      toast({ variant: "destructive", title: "Passwords don't match", description: "Type the new password the same way twice." });
      return;
    }
    setSavingPw(true);
    try {
      await send("/api/account/password", "POST", {
        currentPassword: account?.hasPassword ? currentPassword : undefined,
        newPassword,
      });
      setCurrentPassword(""); setNewPassword(""); setConfirm("");
      queryClient.invalidateQueries({ queryKey: ["account"] });
      toast({ title: "Password updated", description: "Any other devices were signed out." });
    } catch (err) {
      toast({ variant: "destructive", title: "Couldn't update password", description: (err as Error).message });
    } finally {
      setSavingPw(false);
    }
  };

  return (
    <AppLayout>
      <div style={{ maxWidth: 640, margin: "0 auto", padding: "44px clamp(20px, 4vw, 40px) 80px" }}>
        <PageHeader title="Settings" subtitle="Your profile, password and plan." />

        {isLoading || !account ? (
          <Skeleton style={{ height: 260, borderRadius: r.xl }} />
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <Card padded>
              <SectionLabel>Profile</SectionLabel>
              <form onSubmit={saveName} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                <Field label="Name">
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    maxLength={80}
                    autoComplete="name"
                    style={{ ...inputStyle, width: "100%" }}
                  />
                </Field>
                <Field label="Email" hint="To change your email, contact info@simplenow.co.">
                  <input value={account.email} readOnly style={{ ...inputStyle, width: "100%", color: tone[500], background: tone[50] }} />
                </Field>
                <div>
                  <PrimaryButton type="submit" loading={savingName} disabled={!name.trim() || name.trim() === account.name}>
                    Save name
                  </PrimaryButton>
                </div>
              </form>
            </Card>

            <Card padded>
              <SectionLabel>{account.hasPassword ? "Change password" : "Set a password"}</SectionLabel>
              {!account.hasPassword ? (
                <p style={{ fontSize: type.sm, color: tone[500], margin: "-8px 0 16px", lineHeight: 1.5 }}>
                  You sign in with Google. Add a password if you also want to sign in with your email.
                </p>
              ) : null}
              <form onSubmit={savePassword} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                {account.hasPassword ? (
                  <Field label="Current password">
                    <PasswordInput value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} autoComplete="current-password" />
                  </Field>
                ) : null}
                <Field label="New password" hint="At least 8 characters.">
                  <PasswordInput value={newPassword} onChange={(e) => setNewPassword(e.target.value)} autoComplete="new-password" />
                </Field>
                <Field label="Confirm new password">
                  <PasswordInput value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" />
                </Field>
                <div>
                  <PrimaryButton
                    type="submit"
                    loading={savingPw}
                    disabled={newPassword.length < 8 || !confirm || (account.hasPassword && !currentPassword)}
                  >
                    {account.hasPassword ? "Update password" : "Set password"}
                  </PrimaryButton>
                </div>
              </form>
            </Card>

            {billing?.billingEnabled && !billing.isClientOnly ? (
              <Card padded>
                <SectionLabel>Plan</SectionLabel>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                  <p style={{ fontSize: type.base, color: tone[700], margin: 0 }}>
                    You're on <strong style={{ color: BRAND.ink }}>{billing.plan === "pro" ? "Pro" : "Free"}</strong>
                    {billing.projectLimit === null ? ", unlimited sites." : `, ${billing.projectsUsed} of ${billing.projectLimit} site${billing.projectLimit === 1 ? "" : "s"} used.`}
                  </p>
                  <Link href="/app/billing">
                    <SecondaryButton>Plan &amp; billing</SecondaryButton>
                  </Link>
                </div>
              </Card>
            ) : null}

            <p style={{ fontSize: type.xs, color: tone[400], marginTop: 8, borderTop: `1px solid ${line.faint}`, paddingTop: 16 }}>
              Member since {new Date(account.createdAt).toLocaleDateString(undefined, { month: "long", year: "numeric" })}.
            </p>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
