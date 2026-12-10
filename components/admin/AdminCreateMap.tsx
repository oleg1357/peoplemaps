"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AdminField, selectInputCls } from "../AdminPanel";

export default function AdminCreateMap({
  createTitle,
  createDesc,
  createPublic,
  createError,
  createBusy,
  onSubmit,
  setCreateTitle,
  setCreateDesc,
  setCreatePublic,
  isPaid,
  publicMapCount,
  privateMapCount,
  freePublicLimit,
  freePrivateLimit,
  upgradeBusy,
  onUpgrade,
  manageBusy,
  onManage,
}: {
  createTitle: string;
  createDesc: string;
  createPublic: "public" | "private";
  createError: string;
  createBusy: boolean;
  onSubmit: (e: React.FormEvent) => void;
  setCreateTitle: (v: string) => void;
  setCreateDesc: (v: string) => void;
  setCreatePublic: (v: "public" | "private") => void;
  isPaid: boolean;
  publicMapCount: number;
  privateMapCount: number;
  freePublicLimit: number;
  freePrivateLimit: number;
  upgradeBusy: boolean;
  onUpgrade: () => void;
  manageBusy: boolean;
  onManage: () => void;
}) {
  // The free plan holds 2 public maps and 1 private map; Pro lifts both, so
  // the form disables the option (and the submit) that has run out.
  const publicRemaining = Math.max(0, freePublicLimit - publicMapCount);
  const privateRemaining = Math.max(0, freePrivateLimit - privateMapCount);
  const publicLocked = !isPaid && publicRemaining === 0;
  const privateLocked = !isPaid && privateRemaining === 0;
  const chosenLocked = createPublic === "private" ? privateLocked : publicLocked;
  return (
    <form
      className="mt-4 flex max-w-xl flex-col gap-3 rounded-xl border bg-card p-5 shadow-sm"
      onSubmit={onSubmit}
    >
      <h3 className="font-heading text-base font-semibold">Create a new map</h3>
      <AdminField label="Title">
        <Input
          value={createTitle}
          onChange={(e) => setCreateTitle(e.target.value)}
          placeholder="e.g. Best Coffee in Copenhagen"
        />
      </AdminField>
      <AdminField label="Description (optional)">
        <Input
          value={createDesc}
          onChange={(e) => setCreateDesc(e.target.value)}
          placeholder="What is this map about?"
        />
      </AdminField>
      <AdminField label="Visibility">
        <select
          className={selectInputCls}
          value={createPublic}
          onChange={(e) => setCreatePublic(e.target.value as "public" | "private")}
        >
          <option value="public">Public — anyone can view</option>
          {isPaid ? (
            <option value="private">Private — owner only</option>
          ) : (
            <option value="private" disabled={privateLocked}>
              Private — owner only (
              {privateLocked
                ? "free limit reached"
                : `${freePrivateLimit} on the free plan`}
              )
            </option>
          )}
        </select>
      </AdminField>

      {!isPaid && (
        <div className="flex flex-col items-start gap-2 rounded-lg border bg-muted/40 px-3.5 py-3 text-sm">
          <span>
            Free plan: {publicMapCount} of {freePublicLimit} public maps and{" "}
            {privateMapCount} of {freePrivateLimit} private maps used.
          </span>
          <span className="text-xs text-muted-foreground">
            {publicRemaining} public and {privateRemaining} private left · upgrade
            for unlimited maps
          </span>
          <Button type="button" size="sm" disabled={upgradeBusy} onClick={onUpgrade}>
            {upgradeBusy ? "Opening checkout…" : "Upgrade to Pro"}
          </Button>
        </div>
      )}
      {isPaid && (
        <div className="flex flex-col items-start gap-2 rounded-lg border border-green bg-muted/40 px-3.5 py-3 text-sm text-green-dark">
          <span>Pro plan — unlimited public and private maps.</span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={manageBusy}
            onClick={onManage}
          >
            {manageBusy ? "Opening…" : "Manage subscription"}
          </Button>
        </div>
      )}

      {!isPaid && chosenLocked && (
        <p className="text-sm text-muted-foreground">
          {createPublic === "private"
            ? "Your free private map is already used — create this one public, delete it, or upgrade."
            : `All ${freePublicLimit} free public maps are used — create this one private, delete one, or upgrade.`}
        </p>
      )}
      {createError && <p className="text-sm text-destructive">{createError}</p>}
      <Button
        type="submit"
        disabled={createBusy || !createTitle.trim() || chosenLocked}
      >
        {createBusy ? "Creating…" : "Create map"}
      </Button>
    </form>
  );
}