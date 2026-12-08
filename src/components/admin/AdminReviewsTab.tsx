import { useState } from 'react';
import { MessageSquare, Search, Star } from 'lucide-react';
import { apiFetch, formatDateTime } from '../../lib/api';
import type { ReviewStatus } from '../../types/gym';
import {
  CMD_BTN_PRIMARY,
  CMD_CARD,
  CMD_INPUT,
  CMD_SUBCARD,
  statusColorText,
  type AdminReviewRow,
} from './adminTypes';

export interface AdminReviewsPayload {
  summary: {
    totalReviews: number;
    avgOverall: number;
    avgCleanliness: number;
    avgTrainer: number;
    avgEquipment: number;
    counts: Record<ReviewStatus, number>;
  };
  reviews: AdminReviewRow[];
}

interface AdminReviewsTabProps {
  data: AdminReviewsPayload;
  statusFilter: string;
  setStatusFilter: (s: string) => void;
  search: string;
  setSearch: (q: string) => void;
  busy: boolean;
  setBusy: (b: boolean) => void;
  onFeedback: (type: 'ok' | 'err', text: string) => void;
  onRefresh: () => Promise<void>;
}

export function AdminReviewsTab({
  data,
  statusFilter,
  setStatusFilter,
  search,
  setSearch,
  busy,
  setBusy,
  onFeedback,
  onRefresh,
}: AdminReviewsTabProps) {
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editStatus, setEditStatus] = useState<ReviewStatus>('REVIEWED');
  const [editNote, setEditNote] = useState('');

  async function saveModeration(reviewId: number) {
    setBusy(true);
    try {
      await apiFetch(`/api/admin/reviews/${reviewId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: editStatus, adminNote: editNote }),
      });
      onFeedback('ok', `Review #${reviewId} updated to ${editStatus}.`);
      setEditingId(null);
      await onRefresh();
    } catch (err) {
      onFeedback('err', err instanceof Error ? err.message : 'Failed to update review');
    } finally {
      setBusy(false);
    }
  }

  const s = data.summary;

  return (
    <div className="space-y-5">
      {/* Rating Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className={`${CMD_CARD} p-4`}>
          <div className="text-xs text-slate-400">Total Reviews</div>
          <div className="mt-1 font-mono text-2xl font-bold text-white tabular-nums">{s.totalReviews}</div>
        </div>
        <div className={`${CMD_CARD} p-4`}>
          <div className="text-xs text-slate-400">Overall Experience</div>
          <div className="mt-1 font-mono text-2xl font-bold text-[#FF8A00] tabular-nums">
            {s.avgOverall.toFixed(1)} <span className="text-xs font-normal text-slate-400">/ 5</span>
          </div>
        </div>
        <div className={`${CMD_CARD} p-4`}>
          <div className="text-xs text-slate-400">Cleanliness</div>
          <div className="mt-1 font-mono text-2xl font-bold text-emerald-400 tabular-nums">{s.avgCleanliness.toFixed(1)}</div>
        </div>
        <div className={`${CMD_CARD} p-4`}>
          <div className="text-xs text-slate-400">Trainers &amp; Staff</div>
          <div className="mt-1 font-mono text-2xl font-bold text-sky-400 tabular-nums">{s.avgTrainer.toFixed(1)}</div>
        </div>
        <div className={`${CMD_CARD} p-4`}>
          <div className="text-xs text-slate-400">Equipment</div>
          <div className="mt-1 font-mono text-2xl font-bold text-amber-300 tabular-nums">{s.avgEquipment.toFixed(1)}</div>
        </div>
      </div>

      {/* Filters */}
      <div className={`${CMD_CARD} p-4 flex flex-wrap items-center justify-between gap-3`}>
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search member name, HIVE ID, comment..."
            className={`${CMD_INPUT} pl-9`}
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {(['', 'PUBLISHED', 'REVIEWED', 'FLAGGED', 'HIDDEN'] as const).map((st) => (
            <button
              key={st || 'ALL'}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                statusFilter === st
                  ? 'bg-[#FF8A00] text-[#070B14]'
                  : 'bg-[#070B14] text-slate-300 border border-white/[0.08] hover:text-white'
              }`}
            >
              {st || 'All'} ({st ? s.counts[st] : s.totalReviews})
            </button>
          ))}
        </div>
      </div>

      {/* Reviews List */}
      <div className="space-y-4">
        {data.reviews.length === 0 ? (
          <div className={`${CMD_CARD} p-8 text-center text-sm text-slate-400`}>
            No client reviews found matching your filters. Client reviews appear here automatically as soon as members submit feedback.
          </div>
        ) : (
          data.reviews.map((rev) => {
            const isEditing = editingId === rev.id;
            return (
              <div key={rev.id} className={`${CMD_CARD} p-5 space-y-3`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="text-base font-bold text-white">{rev.full_name}</span>
                      <span className="font-mono text-xs text-amber-300">{rev.client_id || rev.member_code}</span>
                      <span className={`font-mono text-xs font-semibold ${statusColorText(rev.status)}`}>
                        {rev.status}
                      </span>
                    </div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      Review Date: <span className="font-mono text-slate-300">{rev.review_date}</span> · Submitted{' '}
                      {formatDateTime(rev.created_at)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 font-mono text-sm font-bold text-[#FF8A00]">
                    <Star className="w-4 h-4 fill-[#FF8A00] text-[#FF8A00]" />
                    {rev.overall_rating}.0 / 5
                  </div>
                </div>

                {/* 4 Category Ratings */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                  <div className={`${CMD_SUBCARD} p-2.5`}>
                    <div className="text-slate-400">Overall Experience</div>
                    <div className="font-mono font-bold text-white mt-0.5">★ {rev.overall_rating} / 5</div>
                    {rev.overall_feedback && <div className="text-[11px] text-slate-400 mt-1">{rev.overall_feedback}</div>}
                  </div>
                  <div className={`${CMD_SUBCARD} p-2.5`}>
                    <div className="text-slate-400">Cleanliness</div>
                    <div className="font-mono font-bold text-emerald-400 mt-0.5">★ {rev.cleanliness_rating} / 5</div>
                    {rev.cleanliness_feedback && <div className="text-[11px] text-slate-400 mt-1">{rev.cleanliness_feedback}</div>}
                  </div>
                  <div className={`${CMD_SUBCARD} p-2.5`}>
                    <div className="text-slate-400">Trainers</div>
                    <div className="font-mono font-bold text-sky-400 mt-0.5">★ {rev.trainer_rating} / 5</div>
                    {rev.trainer_feedback && <div className="text-[11px] text-slate-400 mt-1">{rev.trainer_feedback}</div>}
                  </div>
                  <div className={`${CMD_SUBCARD} p-2.5`}>
                    <div className="text-slate-400">Equipment</div>
                    <div className="font-mono font-bold text-amber-300 mt-0.5">★ {rev.equipment_rating} / 5</div>
                    {rev.equipment_feedback && <div className="text-[11px] text-slate-400 mt-1">{rev.equipment_feedback}</div>}
                  </div>
                </div>

                {rev.written_review && (
                  <p className="text-sm text-slate-200 leading-relaxed bg-[#070B14] border border-white/[0.06] rounded-lg p-3">
                    {rev.written_review}
                  </p>
                )}

                {rev.admin_note && !isEditing && (
                  <div className="text-xs text-amber-300 flex items-start gap-2">
                    <MessageSquare className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                    <span>
                      Admin Note: {rev.admin_note}{' '}
                      {rev.reviewed_at ? `(${formatDateTime(rev.reviewed_at)})` : ''}
                    </span>
                  </div>
                )}

                <div className="pt-2 border-t border-white/[0.06]">
                  {isEditing ? (
                    <div className="flex flex-wrap items-center gap-2.5">
                      <select
                        value={editStatus}
                        onChange={(e) => setEditStatus(e.target.value as ReviewStatus)}
                        className="px-3 py-1.5 text-xs bg-[#070B14] border border-white/15 rounded-lg text-white"
                      >
                        <option value="PUBLISHED">PUBLISHED</option>
                        <option value="REVIEWED">REVIEWED</option>
                        <option value="FLAGGED">FLAGGED</option>
                        <option value="HIDDEN">HIDDEN</option>
                      </select>
                      <input
                        type="text"
                        value={editNote}
                        onChange={(e) => setEditNote(e.target.value)}
                        placeholder="Optional Admin review note / follow-up..."
                        className={`${CMD_INPUT} flex-1 min-w-[200px] py-1.5 text-xs`}
                      />
                      <button type="button" disabled={busy} onClick={() => saveModeration(rev.id)} className={CMD_BTN_PRIMARY}>
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="px-3 py-1.5 text-xs text-slate-400 hover:text-white cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(rev.id);
                        setEditStatus(rev.status || 'REVIEWED');
                        setEditNote(rev.admin_note || '');
                      }}
                      className="text-xs font-semibold text-[#FF8A00] hover:text-amber-300 cursor-pointer"
                    >
                      Manage Review Status &amp; Response Note
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
