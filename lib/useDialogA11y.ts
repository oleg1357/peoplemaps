"use client";

import { useEffect, useRef, type RefObject } from "react";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

// Keyboard behaviour for the map's floating panels (#details, #shape-details):
// focus moves into the panel when it opens, Tab wraps around inside it, Escape
// closes it, and focus goes back to the marker (or the Layers button) that
// opened it. Only a close from inside the panel hands focus back: clicking the
// map or another marker means the next panel takes focus.
export function useDialogA11y(
  ref: RefObject<HTMLElement | null>,
  open: boolean,
  onClose: () => void
): void {
  // The panel's onClose is usually a fresh arrow on every render; keeping it in
  // a ref means the effect below runs once per open instead of on each render
  // (which would take the focus back and forth).
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  // Where focus came from. Kept across the effect's own re-runs (fast refresh
  // and StrictMode re-run it once), which would otherwise record the panel's
  // first control as the opener.
  const openerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const panel = ref.current;
    if (!panel) return;

    const active = document.activeElement;
    if (
      active instanceof HTMLElement &&
      active !== document.body &&
      active !== document.documentElement &&
      !panel.contains(active)
    ) {
      openerRef.current = active;
    }
    const opener = openerRef.current;
    let closedFromInside = false;

    const focusables = () =>
      Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (el) => el.getClientRects().length > 0
      );

    // Move focus in. Closed panels are unmounted, so the first control is the
    // panel's own Close button.
    const first = focusables()[0];
    if (first) first.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        closedFromInside = true;
        closeRef.current();
        return;
      }
      if (e.key !== "Tab") return;
      const items = focusables();
      if (items.length === 0) return;
      const head = items[0];
      const tail = items[items.length - 1];
      const now = document.activeElement;
      const inside = now instanceof Node && panel.contains(now);
      if (e.shiftKey && (now === head || !inside)) {
        e.preventDefault();
        tail.focus();
      } else if (!e.shiftKey && (now === tail || !inside)) {
        e.preventDefault();
        head.focus();
      }
    };

    // A click on one of the panel's own buttons (Close, Delete) closes it too.
    const onPointerDown = (e: PointerEvent) => {
      if (e.target instanceof Node && panel.contains(e.target)) {
        closedFromInside = true;
      }
    };

    panel.addEventListener("keydown", onKey);
    panel.addEventListener("pointerdown", onPointerDown);
    return () => {
      panel.removeEventListener("keydown", onKey);
      panel.removeEventListener("pointerdown", onPointerDown);
      // The focused control goes away with the panel, which drops focus to the
      // page: hand it back to where the panel took it from. A marker can be
      // gone by then (the cluster group rebuilds its icons), so fall back to
      // the map itself, where Tab reaches the markers again.
      const now = document.activeElement;
      const lost = !now || now === document.body || now === document.documentElement;
      if (!closedFromInside || !lost) return;
      const target = opener?.isConnected
        ? opener
        : document.querySelector<HTMLElement>(".map-container .leaflet-container");
      target?.focus();
    };
  }, [ref, open]);
}
