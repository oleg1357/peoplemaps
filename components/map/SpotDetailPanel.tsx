
"use client";

import type {
  Spot,
  SpotStatus,
  Review,
  ReviewComment,
  SpotPhoto,
  SpotPhotoMeta,
} from "@/lib/types";
import { backendLive, reportSpot } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { selectInputCls } from "@/lib/utils";
import { cn } from "cn";
import { useRef } from "react";
import { useDialogA11y } from "@/lib/useDialogA11y";
import { SpotBuilder } from "./SpotBuilder";
import type { SpotDraft } from "@/lib/spot-presets";

export interface SpotDetailBundle {
  reviews: Array<
    Review & { author: string; comments: Array<ReviewComment & { author: string }> }
  >;
  photos: SpotPhotoMeta[];
  avgScore: number | null;
}

export interface EditState {
  id: string;
  review: string;
  score: number;
}

interface SpotDetailPanelProps {
  selected: Spot;
  bundle: SpotDetailBundle;
  status: SpotStatus;
  stale?: boolean;
  onVerify?: () => void;
  onStatus: (s: SpotStatus) => void;
  // The map's settings: visitors may change the status, and may report a spot.
  canSetStatus?: boolean;
  allowReports?: boolean;
  userId: string | null;
  allowReviews?: boolean;
  allowComments?: boolean;
  allowPhotos?: boolean;
  // How many photos one spot keeps (the map's setting, six by default).
  maxPhotos?: number;
  // A failed upload, shown under the photo strip.
  photoError?: string;
  editingSpot: boolean;
  setEditingSpot: (v: boolean) => void;
  startEditSpot: (spot: Spot) => void;
  handleSaveOwnSpot: (e: React.FormEvent) => void;
  // The author's edit, in the same builder the map's add flow uses.
  editDraft: SpotDraft;
  setEditDraft: (draft: SpotDraft) => void;
  editSpotError: string;
  editing: EditState | null;
  setEditing: (v: EditState | null) => void;
  reviewText: string;
  setReviewText: (v: string) => void;
  reviewScore: number;
  setReviewScore: (v: number) => void;
  handleSaveReview: () => void;
  handleVote: (reviewId: string) => void;
  handleDeleteReview: (reviewId: string) => void;
  handleEditReview: (reviewId: string, review: string, score: number) => void;
  commentDrafts: Record<string, string>;
  setCommentDrafts: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  replyTarget: { reviewId: string; commentId: string | null } | null;
  setReplyTarget: (
    v: { reviewId: string; commentId: string | null } | null
  ) => void;
  handleComment: (reviewId: string, parentId: string | null) => void;
  handleDeleteComment: (commentId: string) => void;
  spotPhotos: Record<string, SpotPhoto[]>;
  photosLoading: boolean;
  handlePhoto: (e: React.ChangeEvent<HTMLInputElement>) => void;
  reporting: boolean;
  setReporting: (v: boolean) => void;
  reportReason: string;
  setReportReason: (v: string) => void;
  reportDone: boolean;
  setReportDone: (v: boolean) => void;
  handleDeleteSpot: () => void;
  onClose: () => void;
}

const STATUS_LABEL: Record<SpotStatus, string> = {
  open: "Open",
  closed: "Closed",
  unknown: "Unknown",
};

const PRICE_NOTE = ["Cheap", "Moderate", "Upscale", "Premium"];

// The spot's card: who it is and where, its status, its facts, the photos
// people added and its reviews. The author's edit opens the same builder the
// map's add flow uses.
export function SpotDetailPanel({
  selected,
  bundle,
  status,
  stale = false,
  onVerify,
  onStatus,
  canSetStatus = true,
  allowReports = true,
  userId,
  allowReviews,
  allowComments,
  allowPhotos,
  maxPhotos = 6,
  photoError,
  editingSpot,
  setEditingSpot,
  startEditSpot,
  handleSaveOwnSpot,
  editDraft,
  setEditDraft,
  editSpotError,
  editing,
  setEditing,
  reviewText,
  setReviewText,
  reviewScore,
  setReviewScore,
  handleSaveReview,
  handleVote,
  handleDeleteReview,
  handleEditReview,
  commentDrafts,
  setCommentDrafts,
  replyTarget,
  setReplyTarget,
  handleComment,
  handleDeleteComment,
  spotPhotos,
  photosLoading,
  handlePhoto,
  reporting,
  setReporting,
  reportReason,
  setReportReason,
  reportDone,
  setReportDone,
  handleDeleteSpot,
  onClose,
}: SpotDetailPanelProps) {
  // Keyboard users can reach the whole panel: focus moves in on open, Tab stays
  // inside, Escape closes it, and focus returns to the spot's marker.
  const panelRef = useRef<HTMLDivElement>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  useDialogA11y(panelRef, true, onClose);

  const handleReport = async () => {
    if (!selected._id) return;
    await reportSpot(selected._id, reportReason);
    setReportReason("");
    setReporting(false);
    setReportDone(true);
    setTimeout(() => setReportDone(false), 3000);
  };

  // In demo mode the map data already carries the photo bytes; the live
  // backend fetches them when the card opens.
  const photos: SpotPhoto[] = backendLive
    ? selected._id
      ? spotPhotos[selected._id] ?? []
      : []
    : (bundle.photos as SpotPhoto[]);
  const photoCount = backendLive
    ? bundle.photos.length || photos.length
    : photos.length;
  const price = selected.priceLevel ?? null;
  const mine = Boolean(userId) && selected.createdBy === userId;
  const canReport = allowReports && userId && selected.createdBy !== userId;
  const photosFull = Math.max(1, maxPhotos) <= photoCount;
  const canAddPhoto =
    allowPhotos !== false && Boolean(userId) && !photosFull && !editingSpot;

  return (
    <div
      id="details"
      ref={panelRef}
      className="spot-card absolute right-4 top-4 z-[9999] flex max-h-[calc(100vh-var(--header-h)-32px)] w-[380px] flex-col overflow-hidden rounded-[var(--radius-lg)] border border-border bg-surface text-ink shadow-(--shadow-lg)"
    >
      <header className="spot-card-head">
        <div className="spot-card-title">
          <span className={cn("spot-dot", status)} aria-hidden="true" />
          <div className="min-w-0">
            <h2 className="spot-card-name">{selected.name}</h2>
            <p className="spot-card-address">
              {[selected.street, selected.city].filter(Boolean).join(", ") ||
                "No address"}
            </p>
          </div>
        </div>
        <button
          type="button"
          id="closeDetails"
          className="spot-card-close"
          onClick={onClose}
        >
          Close
        </button>
      </header>

      {((canSetStatus && userId) || stale) && (
        <div className="spot-card-status">
          {canSetStatus && userId && (
            <div className="spot-status" role="group" aria-label="Spot status">
              {(["open", "closed", "unknown"] as SpotStatus[]).map((s) => (
                <button
                  key={s}
                  type="button"
                  className={cn("spot-status-btn", s, status === s && "active")}
                  aria-pressed={status === s}
                  onClick={() => onStatus(s)}
                >
                  {STATUS_LABEL[s]}
                </button>
              ))}
            </div>
          )}
          {stale && (
            <div className="spot-stale">
              <span>⚠ Needs verification</span>
              {userId ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onVerify}
                >
                  I checked it — still valid
                </Button>
              ) : (
                <span className="text-muted-foreground">
                  Sign in to confirm it is still up to date.
                </span>
              )}
            </div>
          )}
        </div>
      )}

      <div id="details-content" className="spot-card-body">
        {editingSpot ? (
          <SpotBuilder
            mode="edit"
            draft={editDraft}
            onChange={setEditDraft}
            activeMap={null}
            coords={[selected.lat, selected.lng]}
            error={editSpotError}
            submitLabel="Save changes"
            onSubmit={handleSaveOwnSpot}
            onCancel={() => setEditingSpot(false)}
          />
        ) : !editing ? (
          <>
            {(price !== null || selected.hoursNote) && (
              <dl className="spot-facts">
                {price !== null && (
                  <div>
                    <dt>Price</dt>
                    <dd>
                      {"$".repeat(Math.max(1, price + 1))}
                      <span className="spot-facts-note">
                        {PRICE_NOTE[
                          Math.min(PRICE_NOTE.length - 1, Math.max(0, price))
                        ]}
                      </span>
                    </dd>
                  </div>
                )}
                {selected.hoursNote && (
                  <div>
                    <dt>Hours</dt>
                    <dd>{selected.hoursNote}</dd>
                  </div>
                )}
              </dl>
            )}

            {selected.tags && selected.tags.length > 0 && (
              <div className="spot-labels" aria-label="Tags">
                {selected.tags.map((t) => (
                  <span key={t} className="spot-label">
                    {t}
                  </span>
                ))}
              </div>
            )}

            {selected.tip && <p className="spot-card-tip">💡 {selected.tip}</p>}

            {(mine || canReport) && (
              <div className="spot-actions">
                {mine && (
                  <>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-green-dark hover:bg-green/10 hover:text-green-dark"
                      onClick={() =>
                        editingSpot ? setEditingSpot(false) : startEditSpot(selected)
                      }
                    >
                      {editingSpot ? "Cancel" : "Edit spot"}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                      onClick={handleDeleteSpot}
                    >
                      Delete
                    </Button>
                  </>
                )}
                {canReport && !reporting && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-muted-foreground hover:text-ink"
                    onClick={() => setReporting(true)}
                  >
                    {reportDone ? "Reported ✓" : "Report"}
                  </Button>
                )}
              </div>
            )}

            {canReport && reporting && (
              <div className="spot-report">
                <Input
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                  placeholder="Reason…"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-green-dark hover:bg-green/10 hover:text-green-dark"
                  onClick={handleReport}
                >
                  Submit report
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-muted-foreground"
                  onClick={() => setReporting(false)}
                >
                  Cancel
                </Button>
              </div>
            )}

            <section className="spot-photos">
              <div className="spot-section-head">
                <h3 className="spot-section-title">
                  Photos
                  <span className="spot-section-count">{photoCount}</span>
                </h3>
                {canAddPhoto && (
                  <button
                    type="button"
                    className="spot-add-photo"
                    onClick={() => photoInput.current?.click()}
                  >
                    Add photo
                  </button>
                )}
              </div>
              {canAddPhoto && (
                <input
                  ref={photoInput}
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  aria-label="Add a photo"
                  onChange={handlePhoto}
                />
              )}
              {photos.length > 0 && (
                <div className="spot-photo-grid">
                  {photos.map((p) => (
                    <img
                      key={p._id}
                      src={p.url ?? p.dataUrl ?? ""}
                      alt={`Photo of ${selected.name}`}
                      className="spot-photo"
                    />
                  ))}
                </div>
              )}
              {photos.length === 0 && photosLoading && (
                <p className="spot-empty">Loading photos…</p>
              )}
              {photos.length === 0 && !photosLoading && allowPhotos !== false && (
                <p className="spot-empty">
                  {userId
                    ? photosFull
                      ? `This spot keeps up to ${maxPhotos} photos.`
                      : "No photos yet — add the first one."
                    : "Sign in to add a photo."}
                </p>
              )}
              {allowPhotos === false && (
                <p className="spot-empty">
                  Photo uploads are disabled for this map.
                </p>
              )}
              {photoError && <p className="spot-error">{photoError}</p>}
            </section>

            <section id="reviews-box" className="spot-reviews">
              <div className="spot-section-head">
                <h3 className="spot-section-title">
                  Reviews
                  <span className="spot-section-count">{bundle.reviews.length}</span>
                </h3>
              </div>

              {bundle.avgScore !== null && (
                <div className="spot-rating">
                  <span className="spot-rating-value">
                    {bundle.avgScore.toFixed(1)}
                  </span>
                  <span className="spot-rating-stars" aria-hidden="true">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <span
                        key={n}
                        className={
                          n <= Math.round(bundle.avgScore as number) ? "on" : "off"
                        }
                      >
                        ★
                      </span>
                    ))}
                  </span>
                  <span className="spot-rating-count">
                    from {bundle.reviews.length} review
                    {bundle.reviews.length === 1 ? "" : "s"}
                  </span>
                </div>
              )}

              {allowReviews === false ? (
                <p className="spot-empty">Reviews are disabled for this map.</p>
              ) : !userId ? (
                <p className="spot-empty">
                  Sign in to review and vote on this spot.
                </p>
              ) : (
                <div className="spot-review-form">
                  <Textarea
                    value={reviewText}
                    onChange={(e) => setReviewText(e.target.value)}
                    placeholder="How was your visit?"
                    rows={2}
                    className="w-full"
                  />
                  <div className="spot-review-form-row">
                    <label className="spot-score">
                      <span>Score</span>
                      <select
                        value={reviewScore}
                        onChange={(e) => setReviewScore(Number(e.target.value))}
                        className={cn(selectInputCls, "w-auto")}
                      >
                        {[1, 2, 3, 4, 5].map((n) => (
                          <option key={n} value={n}>
                            {n}
                          </option>
                        ))}
                      </select>
                    </label>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleSaveReview}
                    >
                      Submit review
                    </Button>
                  </div>
                </div>
              )}

              {bundle.reviews.map((r) => (
                <article id="reviews" key={r._id} className="spot-review">
                  <header className="spot-review-head">
                    <span className="spot-review-score">{r.score}/5</span>
                    <span className="spot-review-author">{r.author}</span>
                    <span id="review-date" className="spot-review-date">
                      {r.date}
                    </span>
                  </header>
                  <p className="spot-review-text">
                    {r.review || <span className="italic">No review</span>}
                  </p>
                  <div className="spot-review-actions">
                    {r._id && userId && (
                      <button
                        type="button"
                        className={cn("spot-helpful", r.voted && "voted")}
                        onClick={() => r._id && handleVote(r._id)}
                      >
                        Helpful{r.helpfulCount ? ` (${r.helpfulCount})` : ""}
                      </button>
                    )}
                    {r._id && userId && allowComments !== false && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="text-muted-foreground hover:text-ink"
                        onClick={() =>
                          setReplyTarget({
                            reviewId: r._id as string,
                            commentId: null,
                          })
                        }
                      >
                        Reply
                      </Button>
                    )}
                    {r._id && Boolean(userId) && r.user_fk === userId && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="text-muted-foreground hover:text-ink"
                        onClick={() =>
                          setEditing({
                            id: r._id as string,
                            review: r.review,
                            score: r.score,
                          })
                        }
                      >
                        Edit
                      </Button>
                    )}
                    {r._id && Boolean(userId) && r.user_fk === userId && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                        onClick={() => handleDeleteReview(r._id!)}
                      >
                        Delete
                      </Button>
                    )}
                  </div>
                  <div className="spot-comments">
                    {(() => {
                      const byParent = new Map<
                        string,
                        (typeof r.comments)[number][]
                      >();
                      const roots: (typeof r.comments)[number][] = [];
                      r.comments.forEach((c) => {
                        if (c.parentId && c._id) {
                          let arr = byParent.get(c.parentId);
                          if (!arr) {
                            arr = [];
                            byParent.set(c.parentId, arr);
                          }
                          arr.push(c);
                        } else {
                          roots.push(c);
                        }
                      });
                      const renderComment = (
                        c: (typeof r.comments)[number],
                        depth: number
                      ) => {
                        const children: (typeof r.comments)[number][] = c._id
                          ? byParent.get(c._id) ?? []
                          : [];
                        const key = `${r._id}:${c._id ?? "root"}`;
                        const isMine = Boolean(userId) && c.user_fk === userId;
                        return (
                          <div
                            key={c._id}
                            className={cn("spot-comment", depth === 0 && "root")}
                          >
                            <div className="spot-comment-head">
                              <strong>{c.author}</strong>
                              <span>{c.date}</span>
                              {isMine && (
                                <Button
                                  type="button"
                                  variant="link"
                                  className="h-auto p-0 text-xs text-destructive hover:text-destructive"
                                  onClick={() =>
                                    c._id && handleDeleteComment(c._id)
                                  }
                                >
                                  Delete
                                </Button>
                              )}
                            </div>
                            <p className="spot-comment-text">{c.text}</p>
                            {r._id && userId && allowComments !== false && (
                              <Button
                                type="button"
                                variant="link"
                                className="mt-0.5 h-auto p-0 text-xs text-muted-foreground hover:text-ink"
                                onClick={() =>
                                  setReplyTarget({
                                    reviewId: r._id as string,
                                    commentId: c._id ?? null,
                                  })
                                }
                              >
                                Reply
                              </Button>
                            )}
                            {r._id &&
                              replyTarget?.reviewId === r._id &&
                              replyTarget.commentId === c._id && (
                                <div className="spot-reply-row">
                                  <Input
                                    autoFocus
                                    value={commentDrafts[key] || ""}
                                    onChange={(e) =>
                                      setCommentDrafts((d) => ({
                                        ...d,
                                        [key]: e.target.value,
                                      }))
                                    }
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter") {
                                        e.preventDefault();
                                        handleComment(
                                          r._id as string,
                                          c._id ?? null
                                        );
                                      }
                                    }}
                                    placeholder="Write a reply…"
                                    className="h-9 flex-1 text-[13px]"
                                  />
                                  <Button
                                    type="button"
                                    variant="link"
                                    className="h-auto p-0 text-xs"
                                    onClick={() =>
                                      handleComment(r._id as string, c._id ?? null)
                                    }
                                  >
                                    Reply
                                  </Button>
                                </div>
                              )}
                            {children.length > 0 && (
                              <div className="spot-comment-children">
                                {children.map((ch) =>
                                  renderComment(ch, depth + 1)
                                )}
                              </div>
                            )}
                          </div>
                        );
                      };
                      return (
                        <>
                          {roots.map((c) => renderComment(c, 0))}
                          {r.comments.length === 0 && (
                            <p className="spot-empty">No comments yet.</p>
                          )}
                          {r._id &&
                            replyTarget?.reviewId === r._id &&
                            replyTarget.commentId === null && (
                              <div className="spot-reply-row">
                                <Input
                                  autoFocus
                                  value={commentDrafts[`${r._id}:root`] || ""}
                                  onChange={(e) =>
                                    setCommentDrafts((d) => ({
                                      ...d,
                                      [`${r._id as string}:root`]:
                                        e.target.value,
                                    }))
                                  }
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") {
                                      e.preventDefault();
                                      handleComment(r._id as string, null);
                                    }
                                  }}
                                  placeholder="Write a reply…"
                                  className="h-9 flex-1 text-[13px]"
                                />
                                <Button
                                  type="button"
                                  variant="link"
                                  className="h-auto p-0 text-xs"
                                  onClick={() => handleComment(r._id as string, null)}
                                >
                                  Reply
                                </Button>
                              </div>
                            )}
                        </>
                      );
                    })()}
                  </div>
                </article>
              ))}
              {bundle.reviews.length === 0 && (
                <p className="spot-empty">No reviews yet — be the first!</p>
              )}
            </section>
          </>
        ) : (
          <div>
            <h3 className="spot-section-title">Edit review</h3>
            <Textarea
              value={editing.review}
              onChange={(e) => setEditing({ ...editing, review: e.target.value })}
              rows={2}
              className="w-full"
            />
            <select
              value={editing.score}
              onChange={(e) =>
                setEditing({ ...editing, score: Number(e.target.value) })
              }
              className={cn(selectInputCls, "my-2 w-auto")}
            >
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  handleEditReview(editing.id, editing.review, editing.score)
                }
              >
                Save
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="text-muted-foreground"
                onClick={() => setEditing(null)}
              >
                Cancel
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
