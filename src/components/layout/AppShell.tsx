import React, { useMemo, useState } from 'react';
import { Bell, LogOut, Menu, Search, X, ChevronRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ROLE_NAVIGATION, type NavItemConfig } from '../../config/navigation';
import { DEFAULT_INSTITUTION, getUserAvatarSrc } from '../../config/institution';
import { CAMPUS_LOCATIONS } from '../../data/campusLocations';
import { apiClient } from '../../services/api';
import { BrandLogo } from '../ui/BrandLogo';
import { SafeImage } from '../ui/SafeImage';
import { NavIcon } from '../ui/Primitives';
import type { NotificationItem, RoleDashboardPayload } from '../../types/campus';

interface AppShellProps {
  activeRoute: string;
  onNavigate: (routeId: string) => void;
  dashboardData: RoleDashboardPayload | null;
  onNavigateToLocation?: (locationId: string, label?: string) => void;
  onOpenGroup?: (groupId: string) => void;
  onNotificationsRead?: () => Promise<void>;
  children: React.ReactNode;
}

export function AppShell({
  activeRoute,
  onNavigate,
  dashboardData,
  onNavigateToLocation,
  onOpenGroup,
  onNotificationsRead,
  children,
}: AppShellProps) {
  const { user, logout } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [readNotificationIds, setReadNotificationIds] = useState<Set<string>>(new Set());

  const navItems: NavItemConfig[] = useMemo(() => {
    if (!user) return [];
    return ROLE_NAVIGATION[user.role];
  }, [user]);

  const groupedNav = useMemo(() => {
    const groups: Array<{ section: string; items: NavItemConfig[] }> = [];
    for (const item of navItems) {
      let existing = groups.find((g) => g.section === item.section);
      if (!existing) {
        existing = { section: item.section, items: [] };
        groups.push(existing);
      }
      existing.items.push(item);
    }
    return groups;
  }, [navItems]);

  const currentNavItem = navItems.find((i) => i.id === activeRoute) ?? navItems[0];

  const notifications: NotificationItem[] = useMemo(() => {
    const raw = dashboardData?.notifications ?? [];
    return raw.map((n) => ({
      ...n,
      read: n.read || readNotificationIds.has(n.id),
    }));
  }, [dashboardData, readNotificationIds]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const results: Array<{
      id: string;
      title: string;
      subtitle: string;
      routeId: string;
      locationId?: string;
      groupId?: string;
    }> = [];

    for (const item of navItems) {
      if (item.label.toLowerCase().includes(q) || item.description.toLowerCase().includes(q)) {
        results.push({
          id: `nav-${item.id}`,
          title: item.label,
          subtitle: `Module · ${item.section}`,
          routeId: item.id,
        });
      }
    }

    if (user?.role === 'student') {
      for (const loc of CAMPUS_LOCATIONS) {
        if (
          loc.name.toLowerCase().includes(q) ||
          loc.shortCode.toLowerCase().includes(q) ||
          loc.category.toLowerCase().includes(q) ||
          (loc.rooms?.some((r) => r.toLowerCase().includes(q)) ?? false)
        ) {
          results.push({
            id: `loc-${loc.id}`,
            title: loc.name,
            subtitle: `Campus Map · ${loc.category}`,
            routeId: 'campus-map',
            locationId: loc.id,
          });
        }
      }
    }

    if (dashboardData) {
      for (const ann of dashboardData.announcements) {
        if (ann.title.toLowerCase().includes(q) || ann.category.toLowerCase().includes(q)) {
          results.push({
            id: `ann-${ann.id}`,
            title: ann.title,
            subtitle: `Notice · ${ann.category}`,
            routeId: user?.role === 'student' ? 'noticeboard' : 'announcements',
          });
        }
      }
      if (dashboardData.role === 'student') {
        for (const asg of dashboardData.assignments) {
          if (
            asg.title.toLowerCase().includes(q) ||
            asg.courseCode.toLowerCase().includes(q) ||
            asg.courseName.toLowerCase().includes(q)
          ) {
            results.push({
              id: `asg-${asg.id}`,
              title: asg.title,
              subtitle: `Assignment · ${asg.courseCode} (${asg.status})`,
              routeId: 'academics',
            });
          }
        }
        for (const evt of dashboardData.events) {
          if (evt.title.toLowerCase().includes(q) || evt.venue.toLowerCase().includes(q)) {
            results.push({
              id: `evt-${evt.id}`,
              title: evt.title,
              subtitle: `Event · ${evt.date}`,
              routeId: 'events',
            });
          }
        }
        for (const grp of dashboardData.groups) {
          if (grp.groupName.toLowerCase().includes(q)) {
            results.push({
              id: `grp-${grp.id}`,
              title: grp.groupName,
              subtitle: `Group · ${grp.groupType}`,
              routeId: 'groups',
              groupId: grp.id,
            });
          }
        }
        for (const item of dashboardData.marketplace) {
          if (item.title.toLowerCase().includes(q) || item.category.toLowerCase().includes(q)) {
            results.push({
              id: `mkt-${item.id}`,
              title: item.title,
              subtitle: `Marketplace · ₹${item.priceInr.toLocaleString('en-IN')}`,
              routeId: 'marketplace',
            });
          }
        }
      }
    }

    return results.slice(0, 8);
  }, [searchQuery, navItems, dashboardData, user?.role]);

  const todayFormatted = useMemo(() => {
    return new Intl.DateTimeFormat('en-IN', {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(new Date());
  }, []);

  if (!user) return null;

  const avatarSrc = getUserAvatarSrc(user.avatarKey);
  const roleLabel =
    user.role === 'student' ? 'Student Portal' : user.role === 'faculty' ? 'Faculty Portal' : 'Admin Console';

  const handleSelectNav = (routeId: string) => {
    onNavigate(routeId);
    setMobileMenuOpen(false);
    setSearchFocused(false);
    setSearchQuery('');
  };

  const handleMarkNotificationsRead = async (ids: string[]) => {
    if (ids.length === 0) return;
    setReadNotificationIds((prev) => new Set([...prev, ...ids]));
    try {
      await apiClient.markNotificationsRead(ids);
      await onNotificationsRead?.();
    } catch {
      // Optimistic local read state already applied
    }
  };

  const handleClickNotification = (item: NotificationItem) => {
    if (!item.read) {
      void handleMarkNotificationsRead([item.id]);
    }
    setNotificationsOpen(false);
    if (item.targetRoute) {
      onNavigate(item.targetRoute);
    }
  };

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col bg-navy-900 text-slate-200">
      <div className="flex h-16 items-center justify-between border-b border-white/10 px-5">
        <button
          type="button"
          onClick={() => handleSelectNav('dashboard')}
          className="text-left focus-visible:outline-none"
        >
          <BrandLogo variant="dark" />
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Close navigation menu"
          className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Institution & Portal Context */}
      <div className="border-b border-white/10 px-5 py-3.5">
        <p className="truncate text-xs font-semibold text-white">{DEFAULT_INSTITUTION.shortName}</p>
        <p className="mt-0.5 text-xs text-slate-400">
          {roleLabel} · Demo Mode
        </p>
      </div>

      {/* Navigation List */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Primary sidebar navigation">
        {groupedNav.map((group) => (
          <div key={group.section}>
            <p className="px-3 pb-1.5 text-[11px] font-semibold tracking-wide text-slate-400">
              {group.section}
            </p>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const isActive = activeRoute === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => handleSelectNav(item.id)}
                      aria-current={isActive ? 'page' : undefined}
                      className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                        isActive
                          ? 'bg-electric-600 text-white'
                          : 'text-slate-300 hover:bg-white/8 hover:text-white'
                      }`}
                    >
                      <NavIcon
                        name={item.iconName}
                        className={`h-4 w-4 shrink-0 ${isActive ? 'text-white' : 'text-slate-400'}`}
                      />
                      <span className="truncate">{item.label}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Bottom User & Logout Bar */}
      <div className="border-t border-white/10 p-3">
        <div className="flex items-center gap-3 rounded-lg px-2 py-2">
          <SafeImage
            src={avatarSrc}
            alt={user.fullName}
            fallbackLabel={user.fullName}
            className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-white/20"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-white">{user.fullName}</p>
            <p className="truncate font-mono text-[11px] text-slate-400">{user.identifier}</p>
          </div>
          <button
            type="button"
            onClick={() => logout()}
            title="Sign out"
            aria-label="Sign out of Campus Buddy"
            className="rounded-lg p-2 text-slate-300 hover:bg-white/10 hover:text-white transition-colors"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 lg:flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-64">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <div
            className="fixed inset-0 bg-navy-950/60"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="fixed inset-y-0 left-0 w-72 max-w-[85vw] shadow-xl">
            {renderSidebarContent()}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-h-screen flex-1 flex-col lg:pl-64">
        {/* Top Header */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="lg:hidden">
              <BrandLogo variant="light" compact />
            </div>
            <div className="hidden min-w-0 items-center gap-2 text-sm lg:flex">
              <span className="font-medium text-slate-400 whitespace-nowrap">{roleLabel}</span>
              <ChevronRight className="h-3.5 w-3.5 text-slate-300 shrink-0" aria-hidden="true" />
              <span className="truncate font-display font-semibold text-navy-900">
                {currentNavItem?.label ?? 'Dashboard'}
              </span>
            </div>
          </div>

          {/* Search Bar */}
          <div className="relative flex-1 max-w-md">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search modules, blocks, notices, assignments, events..."
              aria-label="Search Campus Buddy"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-navy-900 placeholder:text-slate-400 focus:border-electric-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-electric-600/15"
            />
            {searchFocused && searchQuery.trim().length > 0 && (
              <div className="absolute left-0 right-0 top-full mt-1.5 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
                {searchResults.length > 0 ? (
                  <ul className="divide-y divide-slate-100">
                    {searchResults.map((res) => (
                      <li key={res.id}>
                        <button
                          type="button"
                          onMouseDown={() => {
                            setSearchFocused(false);
                            setSearchQuery('');
                            if (res.locationId && onNavigateToLocation) {
                              onNavigateToLocation(res.locationId, res.title);
                            } else if (res.groupId && onOpenGroup) {
                              onOpenGroup(res.groupId);
                            } else {
                              handleSelectNav(res.routeId);
                            }
                          }}
                          className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-slate-50 transition-colors"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-navy-900">{res.title}</p>
                            <p className="truncate text-[11px] text-slate-500">{res.subtitle}</p>
                          </div>
                          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="px-4 py-3 text-xs text-slate-500">
                    No matching modules or items found for "{searchQuery}".
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Right Utilities: Date, Notifications, Profile */}
          <div className="flex items-center gap-3 sm:gap-4 shrink-0">
            <span className="hidden font-mono text-xs text-slate-500 tabular-nums md:inline whitespace-nowrap">
              {todayFormatted}
            </span>

            {/* Notification Popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotificationsOpen((o) => !o);
                  setProfileMenuOpen(false);
                }}
                aria-label="Toggle notifications"
                className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-navy-900 transition-colors"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-electric-600 px-1 font-mono text-[10px] font-semibold text-white tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notificationsOpen && (
                <div className="absolute right-0 top-full mt-2 w-80 max-w-[90vw] rounded-xl border border-slate-200 bg-white shadow-lg z-40">
                  <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                    <span className="font-display text-xs font-semibold text-navy-900">
                      Notifications ({unreadCount} unread)
                    </span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          void handleMarkNotificationsRead(notifications.map((n) => n.id))
                        }
                        className="text-xs font-medium text-electric-600 hover:text-navy-900"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  {notifications.length === 0 ? (
                    <p className="px-4 py-6 text-center text-xs text-slate-500">
                      You are all caught up.
                    </p>
                  ) : (
                    <ul className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
                      {notifications.map((item) => (
                        <li key={item.id}>
                          <button
                            type="button"
                            onClick={() => handleClickNotification(item)}
                            className={`w-full px-4 py-3 text-left transition-colors hover:bg-slate-50 ${
                              item.read ? 'bg-white' : 'bg-blue-50/40'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                              <span className="font-medium text-navy-900">{item.category}</span>
                              <span className="tabular-nums">{item.time}</span>
                            </div>
                            <p className="mt-1 text-xs font-semibold text-navy-900">{item.title}</p>
                            <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                              {item.detail}
                            </p>
                            {item.targetRoute && (
                              <span className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-electric-600">
                                <span>Open module</span>
                                <ChevronRight className="h-3 w-3" />
                              </span>
                            )}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            {/* Profile Avatar Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen((o) => !o);
                  setNotificationsOpen(false);
                }}
                aria-label="Open account menu"
                className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-white py-1 pl-1 pr-2.5 hover:bg-slate-50 transition-colors"
              >
                <SafeImage
                  src={avatarSrc}
                  alt={user.fullName}
                  fallbackLabel={user.fullName}
                  className="h-7 w-7 rounded-md object-cover"
                />
                <span className="hidden max-w-[120px] truncate text-xs font-semibold text-navy-900 sm:inline">
                  {user.fullName.split(' ')[0]}
                </span>
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 top-full mt-2 w-60 rounded-xl border border-slate-200 bg-white py-2 shadow-lg z-40">
                  <div className="border-b border-slate-100 px-4 py-2.5">
                    <p className="truncate text-xs font-semibold text-navy-900">{user.fullName}</p>
                    <p className="mt-0.5 truncate font-mono text-[11px] text-slate-500">
                      {user.identifier} · {user.role.toUpperCase()}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500">Demo Mode Session</p>
                  </div>
                  <div className="py-1">
                    {navItems.some((i) => i.id === 'profile') && (
                      <button
                        type="button"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          onNavigate('profile');
                        }}
                        className="flex w-full items-center px-4 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        My Profile
                      </button>
                    )}
                    {navItems.some((i) => i.id === 'settings') && (
                      <button
                        type="button"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          onNavigate('settings');
                        }}
                        className="flex w-full items-center px-4 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Workspace Settings
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        logout();
                      }}
                      className="flex w-full items-center gap-2 px-4 py-2 text-left text-xs font-medium text-red-700 hover:bg-red-50"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Viewport */}
        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto w-full max-w-[1360px]">{children}</div>
        </main>
      </div>
    </div>
  );
}
