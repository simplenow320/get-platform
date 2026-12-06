import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AppLayout } from "@/components/layout/app-layout";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { BRAND, tone, line, type, r, inputStyle, PageHeader, Pill, SecondaryButton, PrimaryButton } from "@/lib/ui";

// Brand rule: inside the authenticated product UI. No get branding here.

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

interface AdminUser {
  id: number;
  email: string;
  name: string;
  createdAt: string;
  sites: number;
  comped: boolean;
  paying: boolean;
}

export function useIsAdmin() {
  const { data } = useQuery<{ admin: boolean }>({
    queryKey: ["admin-me"],
    queryFn: async () => {
      const res = await fetch(`${BASE}/api/admin/me`, { credentials: "include" });
      if (!res.ok) return { admin: false };
      return res.json();
    },
    staleTime: 5 * 60_000,
  });
  return !!data?.admin;
}

export default function Admin() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState<number | null>(null);

  const { data, isLoading, isError } = useQuery<AdminUser[]>({
    queryKey: ["admin-users", search],
    queryFn: async () => {
      const res = await fetch(`${BASE}/api/admin/users?q=${encodeURIComponent(search)}`, { credentials: "include" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    },
  });

  const setComp = async (u: AdminUser, comped: boolean) => {
    setBusy(u.id);
    try {
      const res = await fetch(`${BASE}/api/admin/users/${u.id}/comp`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ comped }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "Something went wrong.");
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      toast({ title: comped ? `Free Pro given to ${u.email}` : `Free Pro removed from ${u.email}` });
    } catch (err) {
      toast({ variant: "destructive", title: "Couldn't update", description: (err as Error).message });
    } finally {
      setBusy(null);
    }
  };

  return (
    <AppLayout>
      <div style={{ maxWidth: 880, margin: "0 auto", padding: "44px clamp(20px, 4vw, 40px) 80px" }}>
        <PageHeader title="Admin" subtitle="Give free Pro to anyone. They get unlimited sites and are never charged." />

        <form
          onSubmit={(e) => { e.preventDefault(); setSearch(q.trim()); }}
          style={{ display: "flex", gap: 8, marginBottom: 16 }}
        >
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by email or name"
            style={{ ...inputStyle, flex: 1 }}
          />
          <PrimaryButton type="submit">Search</PrimaryButton>
        </form>

        <div style={{ border: `1px solid ${line.faint}`, borderRadius: r.xl, background: BRAND.surface, overflow: "hidden" }}>
          {isLoading ? (
            <div style={{ padding: 20 }}><Skeleton style={{ height: 160, borderRadius: r.lg }} /></div>
          ) : isError ? (
            <p style={{ padding: 20, margin: 0, color: tone[600], fontSize: type.base }}>Couldn't load accounts.</p>
          ) : !data?.length ? (
            <p style={{ padding: 20, margin: 0, color: tone[600], fontSize: type.base }}>No accounts match.</p>
          ) : (
            data.map((u, i) => (
              <div
                key={u.id}
                style={{
                  display: "flex", alignItems: "center", gap: 12, padding: "14px 20px", flexWrap: "wrap",
                  borderTop: i ? `1px solid ${line.faint}` : "none",
                }}
              >
                <div style={{ flex: "1 1 240px", minWidth: 0 }}>
                  <p style={{ margin: 0, fontSize: type.base, fontWeight: 600, color: BRAND.ink, overflow: "hidden", textOverflow: "ellipsis" }}>{u.email}</p>
                  <p style={{ margin: "2px 0 0", fontSize: type.sm, color: tone[500] }}>
                    {u.name} · {u.sites} site{u.sites === 1 ? "" : "s"}
                  </p>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  {u.comped ? <Pill variant="active">Free Pro</Pill> : u.paying ? <Pill variant="published">Paying</Pill> : <Pill>Free</Pill>}
                  {u.comped ? (
                    <SecondaryButton size="sm" loading={busy === u.id} onClick={() => setComp(u, false)}>Remove</SecondaryButton>
                  ) : (
                    <SecondaryButton size="sm" loading={busy === u.id} onClick={() => setComp(u, true)}>Give free Pro</SecondaryButton>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
        <p style={{ fontSize: type.xs, color: tone[400], marginTop: 12 }}>
          Showing up to 50 accounts, most sites first. Removing free Pro doesn't delete any sites.
        </p>
      </div>
    </AppLayout>
  );
}
