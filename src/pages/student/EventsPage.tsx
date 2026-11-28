import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  MapPin,
  Navigation,
  QrCode,
  Search,
  ShieldCheck,
  Ticket,
  Users,
  X,
} from 'lucide-react';
import type { CampusEvent, StudentDashboardPayload } from '../../types/campus';
import { getEventImageSrc } from '../../config/institution';
import { resolveVenueToLocation } from '../../data/campusLocations';
import { apiClient, ApiError } from '../../services/api';
import { SafeImage } from '../../components/ui/SafeImage';
import { EmptyState } from '../../components/ui/Primitives';

interface EventsPageProps {
  data: StudentDashboardPayload;
  onRefresh: () => Promise<void>;
  onNavigateToVenue?: (locationId: string, eventTitle: string) => void;
}

const EVENT_CATEGORIES: Array<'All' | CampusEvent['category']> = [
  'All',
  'Technical',
  'Placement',
  'Workshop',
  'Cultural',
  'Sports',
];

export function EventsPage({ data, onRefresh, onNavigateToVenue }: EventsPageProps) {
  const [activeTab, setActiveTab] = useState<'discover' | 'registered'>('discover');
  const [selectedCategory, setSelectedCategory] = useState<'All' | CampusEvent['category']>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedEvent, setSelectedEvent] = useState<CampusEvent | null>(null);
  const [passEventId, setPassEventId] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [verifyCodeInput, setVerifyCodeInput] = useState('');
  const [checkingIn, setCheckingIn] = useState(false);
  const [checkInError, setCheckInError] = useState<string | null>(null);
  const [busyEventId, setBusyEventId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const featuredEvent = useMemo(
    () => data.events.find((e) => e.featuredImage) ?? data.events[0] ?? null,
    [data.events]
  );

  const registeredEventsCount = useMemo(
    () => data.events.filter((e) => e.isRegistered).length,
    [data.events]
  );

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return data.events.filter((evt) => {
      if (activeTab === 'registered' && !evt.isRegistered) return false;
      if (selectedCategory !== 'All' && evt.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        evt.title.toLowerCase().includes(q) ||
        evt.description.toLowerCase().includes(q) ||
        evt.organizer.toLowerCase().includes(q) ||
        evt.venue.toLowerCase().includes(q)
      );
    });
  }, [data.events, activeTab, selectedCategory, searchQuery]);

  // Keep modal data synchronized after refresh
  const activeModalEvent = useMemo(() => {
    if (!selectedEvent) return null;
    return data.events.find((e) => e.id === selectedEvent.id) ?? selectedEvent;
  }, [data.events, selectedEvent]);

  const activePassEvent = useMemo(() => {
    if (!passEventId) return null;
    return data.events.find((e) => e.id === passEventId && e.isRegistered) ?? null;
  }, [data.events, passEventId]);

  useEffect(() => {
    let cancelled = false;
    if (!activePassEvent || !activePassEvent.passCode) {
      setQrDataUrl('');
      return;
    }
    const payload = `CAMPUS_BUDDY|EVENT:${activePassEvent.id}|PASS:${activePassEvent.passCode}|VENUE:${activePassEvent.venue}`;
    void QRCode.toDataURL(payload, {
      width: 220,
      margin: 2,
      color: { dark: '#0B1F3A', light: '#FFFFFF' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [activePassEvent]);

  const openQrPass = (evt: CampusEvent, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setCheckInError(null);
    setVerifyCodeInput(evt.passCode ?? '');
    setPassEventId(evt.id);
  };

  const handleVerifyCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePassEvent) return;
    setCheckingIn(true);
    setCheckInError(null);
    try {
      const codeToVerify = verifyCodeInput.trim() || activePassEvent.passCode || '';
      const res = await apiClient.checkInCampusEvent(activePassEvent.id, codeToVerify);
      setNotice(
        `Attendance verified for "${activePassEvent.title}" at ${res.checkedInAt}.`
      );
      await onRefresh();
    } catch (err) {
      setCheckInError(
        err instanceof ApiError ? err.message : 'Unable to verify attendance check-in.'
      );
    } finally {
      setCheckingIn(false);
    }
  };

  const handleToggleRegistration = async (evt: CampusEvent, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setBusyEventId(evt.id);
    setNotice(null);
    try {
      const res = await apiClient.toggleEventRegistration(evt.id);
      setNotice(
        res.isRegistered
          ? `Registered for "${evt.title}". Digital QR attendance pass is ready.`
          : `Cancelled your registration for "${evt.title}".`
      );
      await onRefresh();
    } catch (err) {
      setNotice(err instanceof ApiError ? err.message : 'Unable to update event registration.');
    } finally {
      setBusyEventId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Featured Event Hero */}
      {featuredEvent && (
        <section className="relative overflow-hidden rounded-2xl border border-slate-200 bg-navy-900 text-white shadow-sm">
          <div className="grid grid-cols-1 lg:grid-cols-12">
            <div className="relative min-h-[240px] lg:col-span-7 lg:min-h-[300px]">
              <SafeImage
                src={getEventImageSrc(featuredEvent.imageKey)}
                alt={featuredEvent.title}
                className="h-full w-full object-cover"
                fallbackLabel={featuredEvent.title}
              />
              <div
                className="absolute inset-0 bg-gradient-to-t from-navy-950/90 via-navy-950/35 to-transparent lg:bg-gradient-to-r lg:from-transparent lg:via-navy-900/40 lg:to-navy-900"
                aria-hidden="true"
              />
            </div>

            <div className="flex flex-col justify-between p-6 lg:col-span-5 lg:p-7">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-blue-300">
                  Featured Campus Event · {featuredEvent.category}
                </p>
                <h1 className="mt-2 font-display text-2xl font-bold leading-tight tracking-tight text-white">
                  {featuredEvent.title}
                </h1>
                <p className="mt-2.5 line-clamp-3 text-xs leading-relaxed text-slate-300">
                  {featuredEvent.description}
                </p>

                <dl className="mt-4 space-y-2 text-xs text-slate-200">
                  <div className="flex items-center gap-2">
                    <Calendar className="h-3.5 w-3.5 text-blue-300 shrink-0" />
                    <span>
                      {featuredEvent.date} · {featuredEvent.time}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <MapPin className="h-3.5 w-3.5 text-blue-300 shrink-0" />
                    <span>{featuredEvent.venue}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Users className="h-3.5 w-3.5 text-blue-300 shrink-0" />
                    <span className="font-mono tabular-nums">
                      {featuredEvent.registeredCount} / {featuredEvent.capacity} seats filled
                    </span>
                  </div>
                </dl>
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={busyEventId === featuredEvent.id}
                  onClick={() => void handleToggleRegistration(featuredEvent)}
                  className={`rounded-lg px-4 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    featuredEvent.isRegistered
                      ? 'bg-emerald-500 text-white hover:bg-emerald-600'
                      : 'bg-electric-600 text-white hover:bg-blue-500'
                  }`}
                >
                  {busyEventId === featuredEvent.id
                    ? 'Updating...'
                    : featuredEvent.isRegistered
                      ? 'Registered (Click to Cancel)'
                      : 'Reserve Seat Now'}
                </button>
                {featuredEvent.isRegistered && (
                  <button
                    type="button"
                    onClick={() => openQrPass(featuredEvent)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/50 bg-emerald-500/20 px-4 py-2.5 text-xs font-semibold text-emerald-100 hover:bg-emerald-500/30 transition-colors whitespace-nowrap"
                  >
                    <QrCode className="h-3.5 w-3.5" />
                    <span>{featuredEvent.checkedIn ? 'Checked In · Pass' : 'View QR Pass'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedEvent(featuredEvent)}
                  className="rounded-lg border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/20 transition-colors whitespace-nowrap"
                >
                  View Event Details
                </button>
                {onNavigateToVenue && resolveVenueToLocation(featuredEvent.venue) && (
                  <button
                    type="button"
                    onClick={() => {
                      const loc = resolveVenueToLocation(featuredEvent.venue);
                      if (loc) onNavigateToVenue(loc.id, featuredEvent.title);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-blue-400/40 bg-white/10 px-4 py-2.5 text-xs font-semibold text-blue-100 hover:bg-white/20 transition-colors whitespace-nowrap"
                  >
                    <Navigation className="h-3.5 w-3.5" />
                    <span>Navigate to Venue</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Discovery Controls */}
      <section className="rounded-xl border border-slate-200 bg-white px-5 py-4">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1 self-start">
            <button
              type="button"
              onClick={() => setActiveTab('discover')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'discover'
                  ? 'bg-white text-navy-900 shadow-xs'
                  : 'text-slate-600 hover:text-navy-900'
              }`}
            >
              <Calendar className="h-3.5 w-3.5" />
              <span>Discover Events</span>
              <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                ({data.events.length})
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('registered')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'registered'
                  ? 'bg-white text-navy-900 shadow-xs'
                  : 'text-slate-600 hover:text-navy-900'
              }`}
            >
              <Ticket className="h-3.5 w-3.5" />
              <span>My Registered Events</span>
              <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                ({registeredEventsCount})
              </span>
            </button>
          </div>

          <div className="relative w-full md:w-72">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search events, clubs, venues..."
              aria-label="Search campus events"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs text-navy-900 placeholder:text-slate-400 focus:border-electric-600 focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-4 flex items-center gap-2 overflow-x-auto border-t border-slate-100 pt-3.5">
          {EVENT_CATEGORIES.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`shrink-0 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'border-navy-900 bg-navy-900 text-white'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-navy-900'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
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

      {/* Event Cards Grid */}
      {filteredEvents.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white">
          <EmptyState
            title={
              activeTab === 'registered'
                ? 'No registered events yet'
                : 'No campus events match your filters'
            }
            description={
              activeTab === 'registered'
                ? 'Explore upcoming ITER symposiums, hackathons, and workshops to reserve your seat.'
                : 'Try resetting your category or search query to see all upcoming campus events.'
            }
            actionLabel="Browse All Events"
            onAction={() => {
              setActiveTab('discover');
              setSelectedCategory('All');
              setSearchQuery('');
            }}
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {filteredEvents.map((evt) => {
            const fillPct = Math.min(100, Math.round((evt.registeredCount / Math.max(1, evt.capacity)) * 100));
            const seatsLeft = Math.max(0, evt.capacity - evt.registeredCount);
            return (
              <article
                key={evt.id}
                onClick={() => setSelectedEvent(evt)}
                className="group flex cursor-pointer flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs transition-all hover:border-slate-300 hover:shadow-md"
              >
                <div className="relative aspect-[16/9] w-full overflow-hidden bg-slate-100">
                  <SafeImage
                    src={getEventImageSrc(evt.imageKey)}
                    alt={evt.title}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    fallbackLabel={evt.title}
                  />
                  <div className="absolute left-3 top-3 rounded-md bg-navy-900/90 px-2.5 py-1 text-[11px] font-semibold text-white">
                    {evt.category}
                  </div>
                  {evt.isRegistered && (
                    <div
                      className={`absolute right-3 top-3 inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold text-white shadow-xs ${
                        evt.checkedIn ? 'bg-navy-900' : 'bg-emerald-600'
                      }`}
                    >
                      {evt.checkedIn ? (
                        <ShieldCheck className="h-3 w-3 text-emerald-400" />
                      ) : (
                        <CheckCircle2 className="h-3 w-3" />
                      )}
                      <span>{evt.checkedIn ? 'Checked In' : 'Registered'}</span>
                    </div>
                  )}
                </div>

                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span className="truncate font-medium text-electric-600">{evt.organizer}</span>
                    <span className="shrink-0 font-mono font-semibold text-navy-900 tabular-nums">
                      {evt.date}
                    </span>
                  </div>

                  <h2 className="mt-1.5 font-display text-base font-bold text-navy-900 group-hover:text-electric-600 transition-colors">
                    {evt.title}
                  </h2>

                  <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-600">
                    {evt.description}
                  </p>

                  <div className="mt-3 space-y-1 text-xs text-slate-600">
                    <p className="inline-flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                      <span>{evt.time}</span>
                    </p>
                    <p className="flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{evt.venue}</span>
                    </p>
                  </div>

                  {/* Capacity Progress Bar */}
                  <div className="mt-auto pt-4">
                    <div className="flex items-center justify-between text-[11px] font-medium">
                      <span className="text-slate-500">
                        {seatsLeft === 0 ? 'Capacity full' : `${seatsLeft} seats remaining`}
                      </span>
                      <span className="font-mono font-semibold text-navy-900 tabular-nums">
                        {evt.registeredCount}/{evt.capacity}
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full transition-all ${
                          fillPct >= 90 ? 'bg-amber-500' : 'bg-electric-600'
                        }`}
                        style={{ width: `${fillPct}%` }}
                      />
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedEvent(evt);
                        }}
                        className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-navy-900 hover:bg-slate-50 transition-colors whitespace-nowrap"
                      >
                        Event Details
                      </button>
                      {evt.isRegistered && (
                        <button
                          type="button"
                          onClick={(e) => openQrPass(evt, e)}
                          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 transition-colors whitespace-nowrap"
                        >
                          <QrCode className="h-3.5 w-3.5" />
                          <span>{evt.checkedIn ? 'Verified Pass' : 'QR Pass'}</span>
                        </button>
                      )}
                      {onNavigateToVenue && resolveVenueToLocation(evt.venue) && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            const loc = resolveVenueToLocation(evt.venue);
                            if (loc) onNavigateToVenue(loc.id, evt.title);
                          }}
                          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-electric-600 hover:bg-blue-100 transition-colors whitespace-nowrap"
                        >
                          <Navigation className="h-3.5 w-3.5" />
                          <span>Navigate</span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busyEventId === evt.id || (!evt.isRegistered && seatsLeft === 0)}
                        onClick={(e) => void handleToggleRegistration(evt, e)}
                        className={`flex-1 rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap disabled:opacity-50 ${
                          evt.isRegistered
                            ? 'border border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
                            : 'bg-navy-900 text-white hover:bg-navy-800'
                        }`}
                      >
                        {busyEventId === evt.id
                          ? 'Updating...'
                          : evt.isRegistered
                            ? 'Cancel'
                            : seatsLeft === 0
                              ? 'Full'
                              : 'Register'}
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Event Details Modal */}
      {activeModalEvent && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="evt-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/60 p-4 backdrop-blur-xs"
          onClick={() => setSelectedEvent(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative aspect-[16/9] w-full bg-slate-100">
              <SafeImage
                src={getEventImageSrc(activeModalEvent.imageKey)}
                alt={activeModalEvent.title}
                className="h-full w-full object-cover"
                fallbackLabel={activeModalEvent.title}
              />
              <button
                type="button"
                onClick={() => setSelectedEvent(null)}
                aria-label="Close event details"
                className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-lg bg-white/95 text-navy-900 shadow-sm hover:bg-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6">
              <p className="text-xs font-semibold text-electric-600">
                {activeModalEvent.category} · Hosted by {activeModalEvent.organizer}
              </p>
              <h2 id="evt-modal-title" className="mt-1 font-display text-xl font-bold text-navy-900">
                {activeModalEvent.title}
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-700">
                {activeModalEvent.description}
              </p>

              <div className="mt-5 grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-3">
                <div>
                  <p className="text-[11px] font-medium text-slate-500">Date</p>
                  <p className="mt-0.5 font-mono text-xs font-semibold text-navy-900">
                    {activeModalEvent.date}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-medium text-slate-500">Time</p>
                  <p className="mt-0.5 text-xs font-semibold text-navy-900">
                    {activeModalEvent.time}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-medium text-slate-500">Venue</p>
                  <p className="mt-0.5 text-xs font-semibold text-navy-900">
                    {activeModalEvent.venue}
                  </p>
                </div>
              </div>

              {activeModalEvent.highlights && activeModalEvent.highlights.length > 0 && (
                <div className="mt-5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Session Highlights
                  </h3>
                  <ul className="mt-2.5 space-y-2">
                    {activeModalEvent.highlights.map((hl) => (
                      <li key={hl} className="flex items-start gap-2 text-xs text-slate-700">
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 text-emerald-600 shrink-0" />
                        <span>{hl}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                <span className="font-mono text-xs font-semibold text-slate-600 tabular-nums">
                  {activeModalEvent.registeredCount} of {activeModalEvent.capacity} seats reserved
                </span>
                <div className="flex flex-wrap items-center gap-2.5">
                  {activeModalEvent.isRegistered && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = activeModalEvent;
                        setSelectedEvent(null);
                        openQrPass(target);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 transition-colors"
                    >
                      <QrCode className="h-3.5 w-3.5" />
                      <span>{activeModalEvent.checkedIn ? 'Checked-In Pass' : 'Open QR Pass'}</span>
                    </button>
                  )}
                  {onNavigateToVenue && resolveVenueToLocation(activeModalEvent.venue) && (
                    <button
                      type="button"
                      onClick={() => {
                        const loc = resolveVenueToLocation(activeModalEvent.venue);
                        if (loc) {
                          setSelectedEvent(null);
                          onNavigateToVenue(loc.id, activeModalEvent.title);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs font-semibold text-electric-600 hover:bg-blue-100 transition-colors"
                    >
                      <Navigation className="h-3.5 w-3.5" />
                      <span>Navigate to Venue</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busyEventId === activeModalEvent.id}
                    onClick={() => void handleToggleRegistration(activeModalEvent)}
                    className={`rounded-lg px-5 py-2.5 text-xs font-semibold transition-colors ${
                      activeModalEvent.isRegistered
                        ? 'border border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
                        : 'bg-electric-600 text-white hover:bg-blue-700'
                    }`}
                  >
                    {busyEventId === activeModalEvent.id
                      ? 'Updating...'
                      : activeModalEvent.isRegistered
                        ? 'Cancel Registration'
                        : 'Confirm Seat Registration'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Digital QR Attendance Pass Modal */}
      {activePassEvent && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="qr-pass-heading"
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/65 p-4 backdrop-blur-xs"
          onClick={() => setPassEventId(null)}
        >
          <div
            className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between bg-navy-900 px-6 py-4 text-white">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-300">
                  ITER Digital Event Attendance Pass
                </p>
                <h2 id="qr-pass-heading" className="mt-1 font-display text-base font-bold">
                  {activePassEvent.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setPassEventId(null)}
                aria-label="Close QR pass"
                className="rounded-lg p-1 text-slate-300 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-slate-50 p-5 text-center">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt={`QR attendance pass for ${activePassEvent.title}`}
                    className="h-48 w-48 rounded-lg border border-slate-200 bg-white p-2 shadow-xs"
                  />
                ) : (
                  <div className="flex h-48 w-48 items-center justify-center rounded-lg border border-slate-200 bg-white text-xs text-slate-400">
                    Generating QR pass...
                  </div>
                )}

                <p className="mt-3 text-[11px] uppercase tracking-wider text-slate-500">
                  Pass Verification Code
                </p>
                <p className="mt-0.5 font-mono text-sm font-bold tracking-wider text-navy-900">
                  {activePassEvent.passCode ?? 'PENDING'}
                </p>

                <div className="mt-3 text-xs text-slate-600 space-y-0.5">
                  <p className="font-medium text-navy-900">
                    {activePassEvent.date} · {activePassEvent.time}
                  </p>
                  <p>{activePassEvent.venue}</p>
                </div>
              </div>

              {activePassEvent.checkedIn ? (
                <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900">
                  <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">Venue Attendance Verified</p>
                    <p className="mt-0.5 text-emerald-800">
                      Checked in on {activePassEvent.checkedInAt}. Recorded in your Campus Buddy
                      event history.
                    </p>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleVerifyCheckIn} className="space-y-3">
                  <div>
                    <label
                      htmlFor="qr-checkin-code"
                      className="block text-xs font-semibold text-navy-900"
                    >
                      Venue Check-In Verification
                    </label>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      Present this QR at the venue desk or confirm your pass code below to record
                      attendance.
                    </p>
                    <input
                      id="qr-checkin-code"
                      type="text"
                      value={verifyCodeInput}
                      onChange={(e) => setVerifyCodeInput(e.target.value)}
                      placeholder="Enter pass code (e.g., CB-...)"
                      className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs uppercase text-navy-900 focus:border-electric-600 focus:outline-none"
                    />
                  </div>
                  {checkInError && (
                    <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                      <span>{checkInError}</span>
                    </div>
                  )}
                  <button
                    type="submit"
                    disabled={checkingIn}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-electric-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 transition-colors disabled:opacity-60"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    <span>{checkingIn ? 'Verifying Check-In...' : 'Verify Venue Check-In'}</span>
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
