import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { Check } from "lucide-react";
import { AppLayout } from "@/components/layout/app-layout";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import {
  BILLING_STATUS_KEY,
  formatPrice,
  goToStripe,
  useBillingStatus,
} from "@/hooks/use-billing";
import {
  BRAND, tone, line, type, r,
  PageHeader, Card, PrimaryButton, SecondaryButton, Pill,
} from "@/lib/ui";

// Brand rule: this is inside the authenticated product UI. Do NOT render any
// get branding (logo, mascot, wordmark) here.

const PRO_FEATURES = [
  "Unlimited client sites",
  "Invite as many clients as you need",
  "Review queue and activity log on every site",
  "Supports the open-source project",
];

export default function Billing() {
  const { data, isLoading, refetch } = useBillingStatus();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [location, setLocation] = useLocation();
  const [busy, setBusy] = useState<"checkout" | "portal" | null>(null);

  // Handle the return trip from Stripe Checkout.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const result = params.get("checkout");
    if (!result) return undefined;
    if (result === "success") {
      toast({ title: "You're on Pro", description: "Thanks for upgrading." });
      // The webhook can land a second or two after the redirect.
      const t1 = setTimeout(() => refetch(), 1500);
      const t2 = setTimeout(() => refetch(), 5000);
      setLocation(location, { replace: true });
      return () => { clearTimeout(t1); clearTimeout(t2); };
    }
    if (result === "cancelled") {
      toast({ title: "Checkout cancelled", description: "Nothing was charged." });
      setLocation(location, { replace: true });
    }
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const open = async (which: "checkout" | "portal") => {
    setBusy(which);
    try {
      await goToStripe(which === "checkout" ? "/api/billing/checkout" : "/api/billing/portal");
    } catch (err) {
      setBusy(null);
      queryClient.invalidateQueries({ queryKey: BILLING_STATUS_KEY });
      toast({
        variant: "destructive",
        title: "Something went wrong",
        description: err instanceof Error ? err.message : "Please try again.",
      });
    }
  };

  const price = formatPrice(data?.price ?? null);
  const isPro = data?.plan === "pro";

  return (
    <AppLayout>
      <div style={{ maxWidth: 720, margin: "0 auto", padding: "44px clamp(20px, 4vw, 40px) 80px" }}>
        <PageHeader title="Plan & billing" subtitle="Your plan, usage and payment details." />

        {isLoading || !data ? (
          <Skeleton style={{ height: 220, borderRadius: r.xl }} />
        ) : !data.billingEnabled ? (
          <Card padded>
            <p style={{ fontSize: type.md, fontWeight: 600, color: BRAND.ink, margin: 0 }}>
              Billing is off on this server
            </p>
            <p style={{ fontSize: type.base, color: tone[500], marginTop: 6, lineHeight: 1.55 }}>
              This is a self-hosted copy. Every feature is unlocked, with no limits.
            </p>
          </Card>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <Card padded>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                <div>
                  <p style={{ fontSize: type.xs, fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase", color: tone[500], margin: 0 }}>
                    Current plan
                  </p>
                  <p style={{ fontSize: type.xl, fontWeight: 600, letterSpacing: "-0.02em", color: BRAND.ink, margin: "4px 0 0" }}>
                    {isPro ? "Pro" : "Free"}
                  </p>
                </div>
                <Pill variant={isPro ? "active" : "neutral"}>
                  {data.comped
                    ? "Complimentary"
                    : isPro
                      ? data.subscriptionStatus === "past_due" ? "Payment due" : "Active"
                      : "Free"}
                </Pill>
              </div>

              <div style={{ marginTop: 20, paddingTop: 20, borderTop: `1px solid ${line.faint}` }}>
                <p style={{ fontSize: type.base, color: tone[700], margin: 0 }}>
                  <strong style={{ color: BRAND.ink }}>{data.projectsUsed}</strong>
                  {data.projectLimit === null
                    ? ` site${data.projectsUsed === 1 ? "" : "s"}, no limit`
                    : ` of ${data.projectLimit} site${data.projectLimit === 1 ? "" : "s"} used`}
                </p>
                {isPro && data.currentPeriodEnd && !data.comped ? (
                  <p style={{ fontSize: type.sm, color: tone[500], marginTop: 6 }}>
                    {data.cancelAtPeriodEnd ? "Ends on " : "Renews on "}
                    {format(new Date(data.currentPeriodEnd), "MMMM d, yyyy")}
                  </p>
                ) : null}
                {data.subscriptionStatus === "past_due" ? (
                  <p style={{ fontSize: type.sm, color: BRAND.ink, marginTop: 6 }}>
                    Your last payment didn't go through. Update your card to keep Pro.
                  </p>
                ) : null}
              </div>

              {data.canManage ? (
                <div style={{ marginTop: 20 }}>
                  <SecondaryButton loading={busy === "portal"} onClick={() => open("portal")}>
                    Manage billing
                  </SecondaryButton>
                </div>
              ) : null}
            </Card>

            {!isPro ? (
              <Card padded style={{ border: `1px solid ${line.strong}` }}>
                <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                  <p style={{ fontSize: type.lg, fontWeight: 600, color: BRAND.ink, margin: 0 }}>Pro</p>
                  {price ? (
                    <p style={{ fontSize: type.lg, fontWeight: 600, color: BRAND.ink, margin: 0 }}>{price}</p>
                  ) : null}
                </div>
                <p style={{ fontSize: type.base, color: tone[500], marginTop: 6, lineHeight: 1.55 }}>
                  For builders with more than one client site.
                </p>
                <ul style={{ listStyle: "none", padding: 0, margin: "18px 0 22px", display: "flex", flexDirection: "column", gap: 10 }}>
                  {PRO_FEATURES.map((f) => (
                    <li key={f} style={{ display: "flex", alignItems: "center", gap: 10, fontSize: type.base, color: tone[700] }}>
                      <Check style={{ width: 16, height: 16, color: BRAND.ink, flexShrink: 0 }} />
                      {f}
                    </li>
                  ))}
                </ul>
                <PrimaryButton size="lg" block loading={busy === "checkout"} onClick={() => open("checkout")}>
                  Upgrade to Pro
                </PrimaryButton>
                <p style={{ fontSize: type.xs, color: tone[400], marginTop: 10, textAlign: "center" }}>
                  Secure checkout by Stripe. Cancel anytime.
                </p>
              </Card>
            ) : null}
          </div>
        )}
      </div>
    </AppLayout>
  );
}
