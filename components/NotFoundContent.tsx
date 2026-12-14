"use client";

import { useRouter } from "next/navigation";

export function NotFoundContent() {
  const router = useRouter();
  return (
    <div className="page">
      <div id="not-found">
        <span className="home-eyebrow">404</span>
        <h1>Page not found</h1>
        <p id="oops-text">
          There is nothing at this address — the page may have moved, or you may
          not have permission to see it.
        </p>
        <button className="action-btn" type="button" onClick={() => router.push("/map")}>
          Go to the map
        </button>
      </div>
    </div>
  );
}
