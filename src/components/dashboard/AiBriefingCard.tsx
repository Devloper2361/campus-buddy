import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Sparkles, ArrowUpRight, AlertCircle } from 'lucide-react';
import { apiClient, ApiError } from '../../services/api';
import type { BriefingResponse } from '../../types/campus';

interface AiBriefingCardProps {
  onOpenAssistant?: () => void;
}

export function AiBriefingCard({ onOpenAssistant }: AiBriefingCardProps) {
  const [briefing, setBriefing] = useState<BriefingResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadBriefing = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiClient.fetchDailyBriefing();
      if (!data || typeof data.summary !== 'string') {
        throw new ApiError('Received an unexpected response from the AI briefing service.', 502);
      }
      setBriefing({
        ...data,
        insights: Array.isArray(data.insights) ? data.insights : [],
      });
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Could not reach the Gemini briefing service.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBriefing();
  }, [loadBriefing]);

  return (
    <section className="rounded-xl border border-slate-200 bg-white">
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="h-4 w-4 shrink-0 text-iris-600" aria-hidden="true" />
          <h2 className="font-display text-base font-semibold text-navy-900 truncate">
            AI Daily Briefing
          </h2>
        </div>
        <button
          type="button"
          onClick={() => void loadBriefing()}
          disabled={loading}
          aria-label="Refresh AI daily briefing"
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:border-slate-300 hover:text-navy-900 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      <div className="p-5">
        {loading && (
          <div className="space-y-3 animate-pulse" aria-busy="true">
            <div className="h-4 w-5/6 rounded bg-slate-100" />
            <div className="h-3 w-full rounded bg-slate-100" />
            <div className="h-12 w-full rounded-lg bg-slate-50" />
            <div className="h-12 w-full rounded-lg bg-slate-50" />
          </div>
        )}

        {!loading && error && (
          <div className="space-y-3">
            <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <AlertCircle className="h-4 w-4 shrink-0 text-amber-700 mt-0.5" aria-hidden="true" />
              <p className="leading-relaxed">{error}</p>
            </div>
            <button
              type="button"
              onClick={() => void loadBriefing()}
              className="text-xs font-medium text-electric-600 hover:text-navy-900"
            >
              Try generating briefing again
            </button>
          </div>
        )}

        {!loading && !error && briefing && (
          <div className="space-y-4">
            <p className="text-sm leading-relaxed text-slate-700">{briefing.summary}</p>

            <ul className="divide-y divide-slate-100 border-t border-slate-100">
              {briefing.insights.map((insight, index) => {
                const priorityTone =
                  insight.priority === 'High'
                    ? 'text-red-700'
                    : insight.priority === 'Medium'
                      ? 'text-amber-700'
                      : 'text-electric-600';
                return (
                  <li key={`${insight.title}-${index}`} className="py-3 first:pt-3 last:pb-0">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="text-xs font-semibold text-navy-900">{insight.title}</p>
                      <span className={`text-[11px] font-medium shrink-0 ${priorityTone}`}>
                        {insight.priority}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">{insight.detail}</p>
                  </li>
                );
              })}
            </ul>

            <div className="border-t border-slate-100 pt-3">
              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span className="tabular-nums">Updated {briefing.generatedAt} · Gemini AI</span>
                {onOpenAssistant && (
                  <button
                    type="button"
                    onClick={onOpenAssistant}
                    className="inline-flex items-center gap-1 font-semibold text-iris-600 hover:text-navy-900 transition-colors whitespace-nowrap"
                  >
                    <span>Open Assistant</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <p className="mt-1.5 text-[11px] text-slate-400">
                AI-generated recommendations grounded in your live portal records.
              </p>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
