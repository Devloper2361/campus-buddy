import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ImagePlus,
  Mail,
  MapPin,
  Navigation,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import { apiClient, ApiError } from '../../services/api';
import { resolveVenueToLocation } from '../../data/campusLocations';
import type {
  AuthUser,
  LostFoundAiMatch,
  LostFoundCategory,
  LostFoundItem,
} from '../../types/campus';
import { SafeImage } from '../../components/ui/SafeImage';
import { EmptyState } from '../../components/ui/Primitives';

interface LostFoundPageProps {
  user: AuthUser;
  onSyncOverview: () => Promise<void>;
  onNavigateToLocation?: (locationId: string, label?: string) => void;
}

const LF_CATEGORIES: Array<'All' | LostFoundCategory> = [
  'All',
  'Electronics',
  'ID Card & Documents',
  'Bags & Accessories',
  'Books & Stationery',
  'Keys & Bottles',
  'Other',
];

export function LostFoundPage({
  user,
  onSyncOverview,
  onNavigateToLocation,
}: LostFoundPageProps) {
  const [items, setItems] = useState<LostFoundItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyStatusId, setBusyStatusId] = useState<string | null>(null);

  // Filters
  const [typeFilter, setTypeFilter] = useState<'All' | 'Lost' | 'Found'>('All');
  const [categoryFilter, setCategoryFilter] = useState<'All' | LostFoundCategory>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Open' | 'Resolved'>('All');
  const [searchQuery, setSearchQuery] = useState('');

  // Gemini Text-Matching state
  const [aiMatches, setAiMatches] = useState<LostFoundAiMatch[]>([]);
  const [aiMethodNote, setAiMethodNote] = useState<string | null>(null);
  const [aiMatching, setAiMatching] = useState(false);
  const [aiMatchError, setAiMatchError] = useState<string | null>(null);
  const [aiHasRun, setAiHasRun] = useState(false);

  // Report Modal state
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportType, setReportType] = useState<'Lost' | 'Found'>('Lost');
  const [itemName, setItemName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<LostFoundCategory>('Electronics');
  const [location, setLocation] = useState('');
  const [incidentDate, setIncidentDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [contactDetails, setContactDetails] = useState(user.email);
  const [imageDataUrl, setImageDataUrl] = useState('');
  const [imageName, setImageName] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadReports = useCallback(async () => {
    setError(null);
    try {
      const res = await apiClient.getLostFound();
      setItems(res.items);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load Lost & Found reports.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (typeFilter !== 'All' && item.type !== typeFilter) return false;
      if (categoryFilter !== 'All' && item.category !== categoryFilter) return false;
      if (statusFilter === 'Open' && item.status !== 'Open') return false;
      if (statusFilter === 'Resolved' && item.status === 'Open') return false;
      if (!q) return true;
      return (
        item.itemName.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.location.toLowerCase().includes(q) ||
        item.referenceCode.toLowerCase().includes(q)
      );
    });
  }, [items, typeFilter, categoryFilter, statusFilter, searchQuery]);

  const openLostCount = useMemo(
    () => items.filter((i) => i.type === 'Lost' && i.status === 'Open').length,
    [items]
  );
  const openFoundCount = useMemo(
    () => items.filter((i) => i.type === 'Found' && i.status === 'Open').length,
    [items]
  );

  const openReportModal = (type: 'Lost' | 'Found') => {
    setReportType(type);
    setFormError(null);
    setReportModalOpen(true);
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFormError('Please select a valid image file (JPG, PNG, or WebP).');
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      setFormError('Photo must be 3 MB or smaller.');
      return;
    }
    setFormError(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImageDataUrl(reader.result);
        setImageName(file.name);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (itemName.trim().length < 3) {
      setFormError('Item name must be at least 3 characters.');
      return;
    }
    if (description.trim().length < 10) {
      setFormError('Provide a clear description (at least 10 characters) to aid matching.');
      return;
    }
    if (location.trim().length < 3) {
      setFormError('Specify the campus location where the item was lost or found.');
      return;
    }
    if (contactDetails.trim().length < 5) {
      setFormError('Provide valid contact information.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiClient.createLostFoundReport({
        type: reportType,
        itemName: itemName.trim(),
        description: description.trim(),
        category,
        location: location.trim(),
        incidentDate,
        contactDetails: contactDetails.trim(),
        imageUrl: imageDataUrl || undefined,
      });
      setItems((prev) => [res.item, ...prev]);
      setReportModalOpen(false);
      setItemName('');
      setDescription('');
      setLocation('');
      setImageDataUrl('');
      setImageName('');
      setNotice(
        `${res.item.type} item report ${res.item.referenceCode} submitted. Run AI Potential Matches to compare against existing reports.`
      );
      await onSyncOverview();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Unable to submit report.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRunAiMatch = async (focusItemId?: string) => {
    setAiMatching(true);
    setAiMatchError(null);
    setAiHasRun(true);
    try {
      const res = await apiClient.findLostFoundMatches(focusItemId);
      setAiMatches(res.matches ?? []);
      setAiMethodNote(
        res.methodNote ??
          res.note ??
          'Matches are generated by comparing text descriptions, categories, and locations via Gemini (not image recognition).'
      );
    } catch (err) {
      setAiMatchError(
        err instanceof ApiError
          ? err.message
          : 'Unable to run AI matching right now. Please try again.'
      );
    } finally {
      setAiMatching(false);
    }
  };

  const handleUpdateStatus = async (
    item: LostFoundItem,
    status: LostFoundItem['status']
  ) => {
    setBusyStatusId(item.id);
    setNotice(null);
    setError(null);
    try {
      const res = await apiClient.updateLostFoundStatus(item.id, status);
      setItems((prev) => prev.map((entry) => (entry.id === item.id ? res.item : entry)));
      setNotice(`Report ${item.referenceCode} updated to "${status}".`);
      await onSyncOverview();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to update report status.');
    } finally {
      setBusyStatusId(null);
    }
  };

  const itemLookup = useMemo(() => {
    const map = new Map<string, LostFoundItem>();
    for (const item of items) map.set(item.id, item);
    return map;
  }, [items]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="rounded-xl border border-slate-200 bg-white px-6 py-5">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <p className="text-xs font-medium text-slate-500">
              ITER Campus Security & Central Library Desk ·{' '}
              <span className="font-mono tabular-nums">{openLostCount} open lost</span> ·{' '}
              <span className="font-mono tabular-nums">{openFoundCount} open found</span>
            </p>
            <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-navy-900">
              Campus Lost &amp; Found
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Report misplaced belongings or found items across campus blocks, labs, and hostels.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => openReportModal('Lost')}
              className="inline-flex items-center gap-2 rounded-lg bg-navy-900 px-4 py-2 text-xs font-semibold text-white hover:bg-navy-800 transition-colors whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              <span>Report Lost Item</span>
            </button>
            <button
              type="button"
              onClick={() => openReportModal('Found')}
              className="inline-flex items-center gap-2 rounded-lg bg-electric-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition-colors whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              <span>Report Found Item</span>
            </button>
          </div>
        </div>
      </section>

      {/* AI-Assisted Text Matching Panel */}
      <section className="rounded-xl border border-blue-200 bg-white p-5 shadow-xs">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-electric-600" aria-hidden="true" />
              <h2 className="font-display text-base font-bold text-navy-900">
                AI-Assisted Potential Match Finder
              </h2>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Uses Gemini to compare <span className="font-semibold text-navy-900">text descriptions, categories, and campus locations</span> between open Lost and Found reports. Does not perform visual image recognition.
            </p>
          </div>
          <button
            type="button"
            disabled={aiMatching}
            onClick={() => void handleRunAiMatch()}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-navy-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-navy-800 transition-colors disabled:opacity-60 whitespace-nowrap"
          >
            <Sparkles className="h-3.5 w-3.5 text-blue-300" />
            <span>{aiMatching ? 'Comparing Reports...' : 'Find Potential Matches'}</span>
          </button>
        </div>

        {aiMatchError && (
          <div className="mt-4 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{aiMatchError}</span>
          </div>
        )}

        {aiHasRun && !aiMatching && !aiMatchError && (
          <div className="mt-4 border-t border-slate-100 pt-4">
            {aiMatches.length === 0 ? (
              <p className="text-xs text-slate-600">
                No strong text-based matches were detected across currently open Lost and Found items.
              </p>
            ) : (
              <div className="space-y-3">
                <p className="text-xs font-semibold text-navy-900">
                  {aiMatches.length} potential match{aiMatches.length > 1 ? 'es' : ''} identified:
                </p>
                <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                  {aiMatches.map((m) => {
                    const lostObj = itemLookup.get(m.lostItemId);
                    const foundObj = itemLookup.get(m.foundItemId);
                    const confClass =
                      m.confidence === 'High'
                        ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
                        : m.confidence === 'Medium'
                          ? 'text-amber-700 bg-amber-50 border-amber-200'
                          : 'text-slate-600 bg-slate-100 border-slate-200';
                    return (
                      <div
                        key={`${m.lostItemId}-${m.foundItemId}`}
                        className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                            Suggested Pair
                          </span>
                          <span
                            className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${confClass}`}
                          >
                            {m.confidence} Confidence
                          </span>
                        </div>
                        <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                            <p className="text-[11px] font-semibold text-red-700">LOST REPORT</p>
                            <p className="mt-0.5 text-xs font-semibold text-navy-900">
                              {m.lostItemName}
                            </p>
                            {lostObj && (
                              <p className="mt-1 text-[11px] text-slate-500">
                                {lostObj.location} · {lostObj.contactDetails}
                              </p>
                            )}
                          </div>
                          <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                            <p className="text-[11px] font-semibold text-emerald-700">FOUND REPORT</p>
                            <p className="mt-0.5 text-xs font-semibold text-navy-900">
                              {m.foundItemName}
                            </p>
                            {foundObj && (
                              <p className="mt-1 text-[11px] text-slate-500">
                                {foundObj.location} · {foundObj.contactDetails}
                              </p>
                            )}
                          </div>
                        </div>
                        <p className="mt-2.5 text-xs leading-relaxed text-slate-700">
                          <span className="font-semibold text-navy-900">Why it matched:</span>{' '}
                          {m.explanation}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
            {aiMethodNote && (
              <p className="mt-3 text-[11px] text-slate-500">{aiMethodNote}</p>
            )}
          </div>
        )}
      </section>

      {notice && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs font-medium text-navy-900"
        >
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-electric-600 shrink-0" />
            <span>{notice}</span>
          </span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Dismiss notification"
            className="text-slate-500 hover:text-navy-900"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Search & Filter Controls */}
      <section className="rounded-xl border border-slate-200 bg-white px-5 py-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1 self-start">
            {(['All', 'Lost', 'Found'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTypeFilter(t)}
                className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  typeFilter === t
                    ? 'bg-white text-navy-900 shadow-xs'
                    : 'text-slate-600 hover:text-navy-900'
                }`}
              >
                {t === 'All' ? 'All Reports' : `${t} Items`}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[200px] flex-1 sm:w-56 sm:flex-none">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search item, block, ref code..."
                aria-label="Search lost and found reports"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-navy-900 focus:border-electric-600 focus:bg-white focus:outline-none"
              />
            </div>

            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'All' | LostFoundCategory)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-navy-900"
            >
              {LF_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat === 'All' ? 'All Categories' : cat}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'All' | 'Open' | 'Resolved')}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-navy-900"
            >
              <option value="All">All Statuses</option>
              <option value="Open">Open Only</option>
              <option value="Resolved">Resolved / Claimed</option>
            </select>
          </div>
        </div>
      </section>

      {/* Reports Grid */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-48 rounded-xl border border-slate-200 bg-white p-5 animate-pulse">
              <div className="h-3 w-32 rounded bg-slate-200" />
              <div className="mt-3 h-5 w-2/3 rounded bg-slate-200" />
              <div className="mt-3 h-12 w-full rounded bg-slate-100" />
            </div>
          ))}
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white">
          <EmptyState
            title="No Lost & Found reports match your filters"
            description="Try resetting your category, type, or search filters to view all active campus reports."
            actionLabel="Reset Filters"
            onAction={() => {
              setTypeFilter('All');
              setCategoryFilter('All');
              setStatusFilter('All');
              setSearchQuery('');
            }}
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filteredItems.map((item) => {
            const canManageStatus =
              user.role === 'admin' ||
              item.reporterId === user.id ||
              item.reportedBy.includes(user.identifier);
            const resolvedLoc = resolveVenueToLocation(item.location);

            return (
              <article
                key={item.id}
                className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs transition-colors hover:border-slate-300"
              >
                {item.imageUrl && (
                  <div className="h-44 w-full overflow-hidden border-b border-slate-100 bg-slate-100">
                    <SafeImage
                      src={item.imageUrl}
                      alt={item.itemName}
                      className="h-full w-full object-cover"
                      fallbackLabel={item.category}
                    />
                  </div>
                )}

                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span
                        className={`font-semibold uppercase tracking-wide ${
                          item.type === 'Lost' ? 'text-red-700' : 'text-emerald-700'
                        }`}
                      >
                        {item.type}
                      </span>
                      <span className="text-slate-300">·</span>
                      <span className="font-mono text-slate-500">{item.referenceCode}</span>
                    </div>
                    <span
                      className={`font-semibold ${
                        item.status === 'Open' ? 'text-amber-700' : 'text-emerald-700'
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>

                  <h2 className="mt-2 font-display text-base font-bold text-navy-900">
                    {item.itemName}
                  </h2>

                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{item.description}</p>

                  <dl className="mt-4 grid grid-cols-1 gap-1.5 border-t border-slate-100 pt-3.5 text-xs text-slate-600 sm:grid-cols-2">
                    <div className="flex items-center gap-1.5">
                      <Tag className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{item.category}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                      <span className="font-mono tabular-nums">{item.incidentDate}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2 sm:col-span-2">
                      <span className="inline-flex items-center gap-1.5 min-w-0">
                        <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">{item.location}</span>
                      </span>
                      {onNavigateToLocation && resolvedLoc && (
                        <button
                          type="button"
                          onClick={() =>
                            onNavigateToLocation(resolvedLoc.id, `${item.type}: ${item.itemName}`)
                          }
                          className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-electric-600 hover:text-blue-700"
                        >
                          <Navigation className="h-3 w-3" />
                          <span>Map</span>
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 sm:col-span-2">
                      <Mail className="h-3.5 w-3.5 text-electric-600 shrink-0" />
                      <span className="truncate">
                        <span className="font-medium text-navy-900">{item.reportedBy}:</span>{' '}
                        {item.contactDetails}
                      </span>
                    </div>
                  </dl>

                  <div className="mt-auto pt-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                      <span className="text-[11px] text-slate-400">Reported {item.reportedAt}</span>
                      <div className="flex flex-wrap items-center gap-2.5">
                        {item.status === 'Open' && (
                          <button
                            type="button"
                            disabled={aiMatching}
                            onClick={() => void handleRunAiMatch(item.id)}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-electric-600 hover:text-blue-700 disabled:opacity-50"
                          >
                            <Sparkles className="h-3.5 w-3.5" />
                            <span>Check AI Matches</span>
                          </button>
                        )}
                        {canManageStatus &&
                          (item.status === 'Open' ? (
                            <button
                              type="button"
                              disabled={busyStatusId === item.id}
                              onClick={() =>
                                void handleUpdateStatus(
                                  item,
                                  item.type === 'Found' ? 'Claimed' : 'Resolved'
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              <span>
                                {busyStatusId === item.id
                                  ? 'Saving...'
                                  : item.type === 'Found'
                                    ? 'Mark Claimed'
                                    : 'Mark Resolved'}
                              </span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={busyStatusId === item.id}
                              onClick={() => void handleUpdateStatus(item, 'Open')}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                            >
                              <RotateCcw className="h-3 w-3" />
                              <span>{busyStatusId === item.id ? 'Saving...' : 'Reopen'}</span>
                            </button>
                          ))}
                      </div>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Report Lost / Found Modal */}
      {reportModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="lf-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/60 p-4 backdrop-blur-xs"
          onClick={() => setReportModalOpen(false)}
        >
          <div
            className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <div>
                <h2 id="lf-modal-title" className="font-display text-lg font-bold text-navy-900">
                  Report {reportType} Item
                </h2>
                <p className="text-xs text-slate-500">
                  Provide specific colors, labels, and campus block details for better matching.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReportModalOpen(false)}
                aria-label="Close modal"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-navy-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitReport} className="space-y-4 p-6">
              {formError && (
                <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-100 p-1">
                {(['Lost', 'Found'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setReportType(t)}
                    className={`rounded-md py-2 text-xs font-semibold transition-colors ${
                      reportType === t
                        ? 'bg-white text-navy-900 shadow-xs'
                        : 'text-slate-600 hover:text-navy-900'
                    }`}
                  >
                    I {t === 'Lost' ? 'Lost' : 'Found'} an Item
                  </button>
                ))}
              </div>

              <div>
                <label htmlFor="lf-name" className="block text-xs font-semibold text-navy-900">
                  Item Name
                </label>
                <input
                  id="lf-name"
                  type="text"
                  required
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  placeholder="e.g., Black Lenovo Backpack with Silver Keychain"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-navy-900 focus:border-electric-600 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="lf-cat" className="block text-xs font-semibold text-navy-900">
                    Category
                  </label>
                  <select
                    id="lf-cat"
                    value={category}
                    onChange={(e) => setCategory(e.target.value as LostFoundCategory)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-navy-900"
                  >
                    {LF_CATEGORIES.filter((c) => c !== 'All').map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="lf-date" className="block text-xs font-semibold text-navy-900">
                    Date {reportType}
                  </label>
                  <input
                    id="lf-date"
                    type="date"
                    required
                    value={incidentDate}
                    onChange={(e) => setIncidentDate(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-navy-900"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="lf-loc" className="block text-xs font-semibold text-navy-900">
                  Campus Location
                </label>
                <input
                  id="lf-loc"
                  type="text"
                  required
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="e.g., Central Library 2nd Floor Reading Zone / Block C Lab 4"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-navy-900 focus:border-electric-600 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="lf-desc" className="block text-xs font-semibold text-navy-900">
                  Detailed Description
                </label>
                <textarea
                  id="lf-desc"
                  rows={3}
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe brand, color, distinguishing marks, stickers, or contents..."
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-navy-900 focus:border-electric-600 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="lf-contact" className="block text-xs font-semibold text-navy-900">
                  Contact Information
                </label>
                <input
                  id="lf-contact"
                  type="text"
                  required
                  value={contactDetails}
                  onChange={(e) => setContactDetails(e.target.value)}
                  placeholder="College email or Campus Security / Hostel room contact"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-xs text-navy-900 focus:border-electric-600 focus:outline-none"
                />
              </div>

              <div>
                <span className="block text-xs font-semibold text-navy-900">
                  Item Photo (Optional, max 3 MB)
                </span>
                <div className="mt-1.5 flex items-center gap-4">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-navy-900 hover:bg-slate-100">
                    <ImagePlus className="h-4 w-4 text-electric-600" />
                    <span>{imageName ? 'Change Photo' : 'Upload Photo'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleImageUpload}
                      className="sr-only"
                    />
                  </label>
                  {imageName && (
                    <button
                      type="button"
                      onClick={() => {
                        setImageDataUrl('');
                        setImageName('');
                      }}
                      className="text-xs text-red-600 hover:underline"
                    >
                      Remove ({imageName})
                    </button>
                  )}
                </div>
                {imageDataUrl && (
                  <div className="mt-3 h-32 w-48 overflow-hidden rounded-lg border border-slate-200">
                    <img
                      src={imageDataUrl}
                      alt="Uploaded item preview"
                      className="h-full w-full object-cover"
                    />
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setReportModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-electric-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {submitting ? 'Submitting...' : `Submit ${reportType} Report`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
