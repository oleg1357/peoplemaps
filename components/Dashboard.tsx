"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/lib/AuthContext";
import { PageMeta } from "@/components/PageMeta";
import { IconLogout, IconMapMarker, IconList } from "@/components/icons";
import { AdminPanel } from "./AdminPanel";
import ProfilePanel from "./ProfilePanel";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { fetchBillingStatus, type BillingStatus } from "@/lib/api-client";

type DashboardTab = "profile" | "admin";

export default function Dashboard({ initialMapId }: { initialMapId?: string | null }) {
  const { user, logout } = useAuth();
  const [tab, setTab] = useState<DashboardTab>(initialMapId ? "admin" : "profile");

  // The plan and its map quota, loaded once here and shared with the admin
  // panel, so the header and the create form always say the same numbers.
  const [billing, setBilling] = useState<BillingStatus | null>(null);
  const loadBilling = useCallback(async () => {
    try {
      setBilling(await fetchBillingStatus());
    } catch {
      // Keep the last known values; the server still enforces the limits.
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    void loadBilling();
  }, [user, loadBilling]);

  if (!user) {
    return (
      <div className="page">
        <PageMeta title="Dashboard — PeopleMaps" description="Your dashboard." noIndex />
        <div className="flex min-h-[60vh] items-center justify-center px-4">
          <p className="text-muted-foreground">
            You must be signed in to open your dashboard.
          </p>
        </div>
      </div>
    );
  }

  const initials = user.firstName?.slice(0, 1) || user.email?.slice(0, 1) || "?";
  const displayName =
    [user.firstName, user.lastName].filter(Boolean).join(" ") || "Your dashboard";

  return (
    <div className="page">
      <PageMeta title="Dashboard — PeopleMaps" description="Your dashboard." noIndex />

      <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 py-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <Avatar className="size-14 bg-gradient-to-br from-sky-500 to-violet-500 text-xl font-bold text-white">
              <AvatarFallback className="bg-transparent text-xl font-bold text-white">
                {initials}
              </AvatarFallback>
            </Avatar>
            <div>
              <h1 className="m-0 text-[22px] leading-snug text-ink">{displayName}</h1>
              <p className="m-0 text-sm text-muted-foreground">{user.email}</p>
              <p className="mt-1 mb-0 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                <span className="rounded-full bg-chip px-2 py-[2px] font-semibold">
                  {billing?.isPaid ? "Pro plan" : "Free plan"}
                </span>
                {billing && !billing.isPaid && (
                  <span>
                    {billing.publicMapCount} of {billing.freePublicLimit} public ·{" "}
                    {billing.privateMapCount} of {billing.freePrivateLimit}{" "}
                    {billing.freePrivateLimit === 1
                      ? "private map"
                      : "private maps"}
                  </span>
                )}
              </p>
            </div>
          </div>
          <Button type="button" variant="outline" onClick={logout}>
            <IconLogout size={16} /> Log out
          </Button>
        </div>

        <Tabs value={tab} onValueChange={(v) => setTab(v as DashboardTab)}>
          <TabsList
            variant="line"
            className="w-full justify-start border-b border-border pb-0"
          >
            <TabsTrigger value="profile" className="flex-none px-3">
              <IconList size={15} /> My activity
            </TabsTrigger>
            <TabsTrigger value="admin" className="flex-none px-3">
              <IconMapMarker size={15} /> Map admin
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="flex flex-col gap-5">
          {tab === "profile" ? (
            <ProfilePanel />
          ) : (
            <AdminPanel
              initialMapId={initialMapId}
              billing={billing}
              onBillingChange={loadBilling}
            />
          )}
        </div>
      </div>
    </div>
  );
}