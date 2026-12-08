import { useState, type FormEvent } from 'react';
import { CheckCircle2, Star } from 'lucide-react';
import { formatDateTime } from '../../lib/api';
import type { MemberReview } from '../../types/gym';

interface MemberReviewsTabProps {
  serverDate: string;
  reviews: MemberReview[];
  membershipActive: boolean;
  busy: boolean;
  onSubmitReview: (payload: {
    overallRating: number;
    overallFeedback: string;
    cleanlinessRating: number;
    cleanlinessFeedback: string;
    trainerRating: number;
    trainerFeedback: string;
    equipmentRating: number;
    equipmentFeedback: string;
    writtenReview: string;
  }) => Promise<boolean>;
}

function StarPicker({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="text-sm font-semibold text-white">{label}</span>
      <div className="flex items-center gap-1" role="radiogroup" aria-label={label}>
        {[1, 2, 3, 4, 5].map((n) => {
          const filled = n <= value;
          return (
            <button
              key={n}
              type="button"
              disabled={disabled}
              onClick={() => onChange(n)}
              aria-label={`${n} out of 5 stars`}
              className="min-h-[44px] min-w-[40px] flex items-center justify-center rounded-lg hover:bg-white/[0.05] cursor-pointer disabled:opacity-50"
            >
              <Star
                className={`w-5 h-5 transition-colors ${
                  filled ? 'fill-[#FF8A00] text-[#FF8A00]' : 'text-[#A1A8B3]/50'
                }`}
              />
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function MemberReviewsTab({ serverDate, reviews, membershipActive, busy, onSubmitReview }: MemberReviewsTabProps) {
  const [overallRating, setOverallRating] = useState(5);
  const [overallFeedback, setOverallFeedback] = useState('');
  const [cleanlinessRating, setCleanlinessRating] = useState(5);
  const [cleanlinessFeedback, setCleanlinessFeedback] = useState('');
  const [trainerRating, setTrainerRating] = useState(5);
  const [trainerFeedback, setTrainerFeedback] = useState('');
  const [equipmentRating, setEquipmentRating] = useState(5);
  const [equipmentFeedback, setEquipmentFeedback] = useState('');
  const [writtenReview, setWrittenReview] = useState('');
  const [submittedNotice, setSubmittedNotice] = useState(false);

  const alreadyReviewedToday = reviews.some((r) => r.review_date === serverDate);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const ok = await onSubmitReview({
      overallRating,
      overallFeedback,
      cleanlinessRating,
      cleanlinessFeedback,
      trainerRating,
      trainerFeedback,
      equipmentRating,
      equipmentFeedback,
      writtenReview,
    });
    if (ok) {
      setOverallFeedback('');
      setCleanlinessFeedback('');
      setTrainerFeedback('');
      setEquipmentFeedback('');
      setWrittenReview('');
      setSubmittedNotice(true);
    }
  }

  return (
    <div className="space-y-5">
      {/* Feedback Submission Form */}
      <form onSubmit={handleSubmit} className="rounded-2xl bg-[#171B22] border border-white/[0.08] p-5 space-y-5">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-[#FF8A00]">Member Feedback</div>
          <h2 className="text-xl font-bold text-white mt-0.5">Rate Your HIVE FITNESS Experience</h2>
          <p className="text-xs text-[#A1A8B3] mt-1">
            Your feedback is private to you and gym administration to help improve club quality.
          </p>
        </div>

        {submittedNotice && (
          <div className="p-3.5 rounded-xl bg-[#22C55E]/15 border border-[#22C55E]/40 text-xs text-[#22C55E] flex items-center gap-2 font-semibold">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            Thank you! Your review has been securely recorded.
          </div>
        )}

        {!membershipActive ? (
          <div className="p-4 rounded-xl bg-[#F59E0B]/15 border border-[#F59E0B]/40 text-xs text-[#F59E0B] font-medium">
            Active membership required. Complete plan selection and payment verification to unlock gym reviews.
          </div>
        ) : alreadyReviewedToday ? (
          <div className="p-4 rounded-xl bg-[#202630] border border-white/[0.08] text-xs text-[#A1A8B3]">
            You have already submitted a gym review for <span className="font-mono text-white">{serverDate}</span>. You can submit another review tomorrow.
          </div>
        ) : (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-[#202630] border border-white/[0.06] space-y-2">
              <StarPicker label="Overall Gym Experience" value={overallRating} onChange={setOverallRating} disabled={busy} />
              <input
                type="text"
                value={overallFeedback}
                onChange={(e) => setOverallFeedback(e.target.value)}
                placeholder="Overall atmosphere or facility note (optional)"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0B0D10] border border-white/[0.1] text-sm text-white placeholder-[#A1A8B3]/50 focus:outline-none focus:border-[#FF8A00]"
              />
            </div>

            <div className="grid sm:grid-cols-3 gap-3">
              <div className="p-4 rounded-xl bg-[#202630] border border-white/[0.06] space-y-2">
                <StarPicker label="Cleanliness" value={cleanlinessRating} onChange={setCleanlinessRating} disabled={busy} />
                <input
                  type="text"
                  value={cleanlinessFeedback}
                  onChange={(e) => setCleanlinessFeedback(e.target.value)}
                  placeholder="Floor, lockers, restrooms..."
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0D10] border border-white/[0.1] text-xs text-white placeholder-[#A1A8B3]/50 focus:outline-none focus:border-[#FF8A00]"
                />
              </div>

              <div className="p-4 rounded-xl bg-[#202630] border border-white/[0.06] space-y-2">
                <StarPicker label="Trainer Experience" value={trainerRating} onChange={setTrainerRating} disabled={busy} />
                <input
                  type="text"
                  value={trainerFeedback}
                  onChange={(e) => setTrainerFeedback(e.target.value)}
                  placeholder="Coaching, batch guidance..."
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0D10] border border-white/[0.1] text-xs text-white placeholder-[#A1A8B3]/50 focus:outline-none focus:border-[#FF8A00]"
                />
              </div>

              <div className="p-4 rounded-xl bg-[#202630] border border-white/[0.06] space-y-2">
                <StarPicker label="Equipment" value={equipmentRating} onChange={setEquipmentRating} disabled={busy} />
                <input
                  type="text"
                  value={equipmentFeedback}
                  onChange={(e) => setEquipmentFeedback(e.target.value)}
                  placeholder="Machines, racks, weights..."
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0D10] border border-white/[0.1] text-xs text-white placeholder-[#A1A8B3]/50 focus:outline-none focus:border-[#FF8A00]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#A1A8B3] mb-1.5">Written Review Comment</label>
              <textarea
                rows={3}
                value={writtenReview}
                onChange={(e) => setWrittenReview(e.target.value)}
                placeholder="Share details about what you liked or what we can improve..."
                className="w-full px-3.5 py-3 rounded-xl bg-[#0B0D10] border border-white/[0.1] text-sm text-white placeholder-[#A1A8B3]/50 focus:outline-none focus:border-[#FF8A00]"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full sm:w-auto min-h-[48px] px-6 rounded-xl bg-[#FF8A00] hover:bg-[#FF9E2C] disabled:opacity-50 text-[#0B0D10] text-sm font-bold cursor-pointer transition-colors"
            >
              {busy ? 'Submitting Review...' : 'Submit Review'}
            </button>
          </div>
        )}
      </form>

      {/* Member's Own Submitted Reviews */}
      <div className="rounded-2xl bg-[#171B22] border border-white/[0.08] overflow-hidden">
        <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between">
          <h3 className="text-base font-bold text-white">Your Previous Reviews</h3>
          <span className="text-xs font-mono text-[#A1A8B3] tabular-nums">{reviews.length} submitted</span>
        </div>

        {reviews.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#A1A8B3]">
            You have not submitted any reviews yet.
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {reviews.map((rev) => (
              <div key={rev.id} className="p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Star
                        key={s}
                        className={`w-4 h-4 ${
                          s <= rev.overall_rating ? 'fill-[#FF8A00] text-[#FF8A00]' : 'text-[#A1A8B3]/30'
                        }`}
                      />
                    ))}
                    <span className="ml-1.5 font-mono text-xs font-bold text-white tabular-nums">
                      {rev.overall_rating}/5
                    </span>
                  </div>
                  <span className="font-mono text-xs text-[#A1A8B3] tabular-nums">{formatDateTime(rev.created_at)}</span>
                </div>

                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="p-2.5 rounded-xl bg-[#202630]">
                    <div className="text-[#A1A8B3]">Cleanliness</div>
                    <div className="font-mono font-bold text-white tabular-nums mt-0.5">{rev.cleanliness_rating}/5</div>
                    {rev.cleanliness_feedback && <div className="text-[11px] text-[#A1A8B3] mt-1">{rev.cleanliness_feedback}</div>}
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#202630]">
                    <div className="text-[#A1A8B3]">Trainer</div>
                    <div className="font-mono font-bold text-white tabular-nums mt-0.5">{rev.trainer_rating}/5</div>
                    {rev.trainer_feedback && <div className="text-[11px] text-[#A1A8B3] mt-1">{rev.trainer_feedback}</div>}
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#202630]">
                    <div className="text-[#A1A8B3]">Equipment</div>
                    <div className="font-mono font-bold text-white tabular-nums mt-0.5">{rev.equipment_rating}/5</div>
                    {rev.equipment_feedback && <div className="text-[11px] text-[#A1A8B3] mt-1">{rev.equipment_feedback}</div>}
                  </div>
                </div>

                {rev.overall_feedback && (
                  <div className="text-xs text-white/90">
                    <span className="text-[#A1A8B3]">Experience: </span>
                    {rev.overall_feedback}
                  </div>
                )}
                {rev.written_review && (
                  <p className="text-sm text-white leading-relaxed bg-[#202630]/60 p-3 rounded-xl border border-white/[0.06]">
                    {rev.written_review}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
