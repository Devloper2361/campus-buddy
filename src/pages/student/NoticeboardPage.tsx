import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Loader2,
  MapPin,
  Search,
  Sparkles,
  Users,
} from 'lucide-react';
import type {
  AnnouncementItem,
  NoticeSummaryResponse,
  StudentDashboardPayload,
} from '../../types/campus';
import { apiClient } from '../../services/api';

interface NoticeboardPageProps {
  data: StudentDashboardPayload;
  onNavigate: (pageId: string) => void;
  onNavigateToLocation?: (locationId: string, label?: string) => void;
}

const CATEGORIES: Array<'All' | AnnouncementItem['category']> = [
  'All',
  'Examination',
  'Academic',
  'Campus',
  'Placement',
];

export function NoticeboardPage({
  data,
  onNavigate,
  onNavigateToLocation,
}: NoticeboardPageProps) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'All' | AnnouncementItem['category']>('All');
  const [urgentOnly, setUrgentOnly] = useState(false);

  const [summaries, setSummaries] = useState<Record<string, NoticeSummaryResponse>>({});
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [errorById, setErrorById] = useState<Record<string, string>>({});

  const filteredNotices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.announcements.filter((ann) => {
      if (category !== 'All' && ann.category !== category) return false;
      if (urgentOnly && ann.priority !== 'Urgent') return false;
      if (
        q &&
        !ann.title.toLowerCase().includes(q) &&
        !ann.body.toLowerCase().includes(q) &&
        !ann.authorName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [data.announcements, category, urgentOnly, search]);

  const handleSummarize = async (ann: AnnouncementItem) => {
    setLoadingId(ann.id);
    setErrorById((prev) => {
      const copy = { ...prev };
      delete copy[ann.id];
      return copy;
    });
    try {
      const res = await apiClient.summarizeNotice({ announcementId: ann.id });
      setSummaries((prev) => ({ ...prev, [ann.id]: res }));
    } catch (err) {
      setErrorById((prev) => ({
        ...prev,
        [ann.id]:
          err instanceof Error ? err.message : 'Gemini AI could not summarize this circular right now.',
      }));
    } finally {
      setLoadingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-navy-900">
            University Noticeboard & Circulars
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Official ITER, SOA University examination, academic, campus, and placement circulars with on-demand Gemini AI summarization.
          </p>
        </div>
        <span className="text-xs font-medium text-slate-500 tabular-nums">
          {data.announcements.length} official notices posted
        </span>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search circulars by title, exam date, department, or issuer..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs text-navy-900 placeholder:text-slate-400 focus:border-electric-600 focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                category === cat
                  ? 'bg-navy-900 text-white'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {cat}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setUrgentOnly((v) => !v)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              urgentOnly
                ? 'bg-red-600 text-white'
                : 'border border-red-200 bg-red-50/50 text-red-700 hover:bg-red-50'
            }`}
          >
            Urgent Only
          </button>
        </div>
      </div>

      {/* Circulars Feed */}
      <div className="space-y-4">
        {filteredNotices.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
            <p className="font-display text-sm font-semibold text-navy-900">
              No matching university notices
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Try clearing your search filter or switching to All categories.
            </p>
          </div>
        ) : (
          filteredNotices.map((ann) => {
            const summary = summaries[ann.id];
            const isSummarizing = loadingId === ann.id;
            const errMsg = errorById[ann.id];

            return (
              <article
                key={ann.id}
                className="rounded-xl border border-slate-200 bg-white p-5 transition-colors"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={`font-semibold ${
                          ann.priority === 'Urgent' ? 'text-red-700' : 'text-electric-600'
                        }`}
                      >
                        {ann.priority === 'Urgent' ? 'URGENT · ' : ''}
                        {ann.category}
                      </span>
                      <span className="text-slate-300">·</span>
                      <span className="text-slate-600">{ann.audience}</span>
                      <span className="text-slate-300">·</span>
                      <span className="text-slate-500">{ann.postedAt}</span>
                    </div>
                    <h2 className="mt-1.5 font-display text-base font-semibold text-navy-900">
                      {ann.title}
                    </h2>
                  </div>

                  <button
                    type="button"
                    disabled={isSummarizing}
                    onClick={() => handleSummarize(ann)}
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50/70 px-3.5 py-2 text-xs font-semibold text-electric-700 hover:bg-blue-100 disabled:opacity-60 transition-colors whitespace-nowrap"
                  >
                    {isSummarizing ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Summarizing...
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-3.5 w-3.5" />
                        {summary ? 'Regenerate AI Summary' : 'Summarize with Gemini'}
                      </>
                    )}
                  </button>
                </div>

                <p className="mt-3 text-sm leading-relaxed text-slate-700">{ann.body}</p>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs">
                  <span className="text-slate-500">
                    Issued by <strong className="font-semibold text-navy-900">{ann.authorName}</strong> ({ann.authorRole})
                  </span>

                  <div className="flex flex-wrap items-center gap-3">
                    {ann.category === 'Examination' && (
                      <>
                        <button
                          type="button"
                          onClick={() => onNavigate('attendance')}
                          className="inline-flex items-center gap-1 font-semibold text-electric-600 hover:text-navy-900"
                        >
                          Check 75% Eligibility
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onNavigate('academics')}
                          className="inline-flex items-center gap-1 font-semibold text-electric-600 hover:text-navy-900"
                        >
                          Exam Prep Schedule
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                    {ann.category === 'Campus' && onNavigateToLocation && (
                      <button
                        type="button"
                        onClick={() => onNavigateToLocation('loc-central-library', 'Central Library')}
                        className="inline-flex items-center gap-1 font-semibold text-electric-600 hover:text-navy-900"
                      >
                        <MapPin className="h-3.5 w-3.5" />
                        Route to Central Library
                      </button>
                    )}
                    {ann.category === 'Placement' && (
                      <button
                        type="button"
                        onClick={() => onNavigate('events')}
                        className="inline-flex items-center gap-1 font-semibold text-electric-600 hover:text-navy-900"
                      >
                        View Placement Briefing Event
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {errMsg && (
                  <div className="mt-3 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{errMsg}</span>
                  </div>
                )}

                {summary && (
                  <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50/50 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-navy-900">
                        <Sparkles className="h-3.5 w-3.5 text-electric-600" />
                        Gemini AI Circular Digest
                      </span>
                      <span className="text-[11px] text-slate-500">
                        AI summary of notice text above · Verify against full official text
                      </span>
                    </div>

                    <p className="mt-2 text-xs leading-relaxed text-slate-800">{summary.summary}</p>

                    <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                      {summary.keyDates.length > 0 && (
                        <div className="rounded-lg border border-slate-200 bg-white p-3">
                          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                            <Calendar className="h-3.5 w-3.5 text-electric-600" />
                            Key Dates & Deadlines
                          </p>
                          <ul className="mt-1.5 space-y-1">
                            {summary.keyDates.map((d, idx) => (
                              <li key={idx} className="text-xs font-medium text-navy-900">
                                • {d}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {summary.actionItems.length > 0 && (
                        <div className="rounded-lg border border-slate-200 bg-white p-3">
                          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                            Required Student Actions
                          </p>
                          <ul className="mt-1.5 space-y-1">
                            {summary.actionItems.map((act, idx) => (
                              <li key={idx} className="text-xs text-slate-700">
                                • {act}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>

                    <p className="mt-2.5 flex items-center gap-1.5 text-[11px] text-slate-600">
                      <Users className="h-3.5 w-3.5 text-slate-400" />
                      Applies to: <span className="font-medium text-navy-900">{summary.affectedAudience}</span>
                    </p>
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}
