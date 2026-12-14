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
  ownedCount,
  limit,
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
  // One flat limit for everyone: five maps, public or private (lib/plan.ts).
  ownedCount: number;
  limit: number;
}) {
  const left = Math.max(0, limit - ownedCount);
  const full = left === 0;
  return (
    <form
      className="mt-4 mb-4 flex max-w-xl flex-col gap-3 rounded-xl border bg-card p-5 shadow-sm"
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
          aria-label="Visibility"
          value={createPublic}
          onChange={(e) => setCreatePublic(e.target.value as "public" | "private")}
        >
          <option value="public">Public — anyone can view</option>
          <option value="private">Private — owner only</option>
        </select>
        <span className="text-[11px] font-normal text-muted-foreground">
          {ownedCount} of {limit} maps used
          {full ? " — delete one to make room." : ` · ${left} left`}
        </span>
      </AdminField>

      {full && (
        <p className="text-sm text-muted-foreground">
          You can own up to {limit} maps. Delete one to make room for another.
        </p>
      )}
      {createError && <p className="text-sm text-destructive">{createError}</p>}
      <Button
        type="submit"
        disabled={createBusy || !createTitle.trim() || full}
      >
        {createBusy ? "Creating…" : "Create map"}
      </Button>
    </form>
  );
}
