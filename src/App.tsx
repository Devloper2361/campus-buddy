import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { isRouteAllowedForRole } from './config/navigation';
import { apiClient, ApiError } from './services/api';
import type { RoleDashboardPayload } from './types/campus';
import { AuthPage } from './pages/AuthPage';
import { AppShell } from './components/layout/AppShell';
import { DashboardSkeleton } from './components/ui/Primitives';
import { StudentDashboard } from './pages/student/StudentDashboard';
import { AcademicsPage } from './pages/student/AcademicsPage';
import { AttendancePage } from './pages/student/AttendancePage';
import { TimetablePage } from './pages/student/TimetablePage';
import { NoticeboardPage } from './pages/student/NoticeboardPage';
import { MarketplacePage } from './pages/student/MarketplacePage';
import { EventsPage } from './pages/student/EventsPage';
import { LostFoundPage } from './pages/student/LostFoundPage';
import { CampusMapPage, type MapNavigationTarget } from './pages/student/CampusMapPage';
import { FacultyDashboard } from './pages/faculty/FacultyDashboard';
import { FacultyAttendancePage } from './pages/faculty/FacultyAttendancePage';
import { AdminDashboard } from './pages/admin/AdminDashboard';
import { AIAssistantPage, type AiInitialPrompt } from './pages/shared/AIAssistantPage';
import { GroupsPage } from './pages/shared/GroupsPage';
import { ProfileSettingsPage } from './pages/shared/ProfileSettingsPage';
import { ModuleWorkspacePage } from './pages/shared/ModuleWorkspacePage';

function CampusWorkspace() {
  const { user, loading: authLoading } = useAuth();
  const [activeRoute, setActiveRoute] = useState<string>('dashboard');
  const [activeGroupId, setActiveGroupId] = useState<string | null>(null);
  const [mapTarget, setMapTarget] = useState<MapNavigationTarget | null>(null);
  const [aiInitialPrompt, setAiInitialPrompt] = useState<AiInitialPrompt | null>(null);
  const [dashboardData, setDashboardData] = useState<RoleDashboardPayload | null>(null);
  const [dataLoading, setDataLoading] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    if (!user) {
      setDashboardData(null);
      return;
    }
    setDataLoading(true);
    setDataError(null);
    try {
      const payload = await apiClient.getDashboardOverview();
      setDashboardData(payload);
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Unable to load your campus workspace right now.';
      setDataError(msg);
    } finally {
      setDataLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!user) {
      setActiveRoute('dashboard');
      setActiveGroupId(null);
      setMapTarget(null);
      setAiInitialPrompt(null);
      setDashboardData(null);
      return;
    }
    // Enforce strict role-based routing whenever user/role changes
    setActiveRoute((current) => (isRouteAllowedForRole(user.role, current) ? current : 'dashboard'));
    void loadOverview();
  }, [user, loadOverview]);

  const handleNavigate = useCallback(
    (routeId: string) => {
      if (!user) return;
      if (!isRouteAllowedForRole(user.role, routeId)) {
        setActiveRoute('dashboard');
        return;
      }
      if (routeId !== 'groups' && routeId !== 'official-groups' && routeId !== 'groups-management') {
        setActiveGroupId(null);
      }
      setActiveRoute(routeId);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [user]
  );

  const handleOpenGroup = useCallback(
    (groupId: string) => {
      if (!user || user.role !== 'student') return;
      setActiveGroupId(groupId);
      setActiveRoute('groups');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [user]
  );

  const handleNavigateToMapLocation = useCallback(
    (locationId: string, label?: string) => {
      if (!user || user.role !== 'student') return;
      setMapTarget({ locationId, eventTitle: label ?? 'Campus Destination', nonce: Date.now() });
      setActiveRoute('campus-map');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [user]
  );

  const handleOpenAiPrompt = useCallback(
    (payload: { tab: 'tutor' | 'assignment'; subject?: string; prompt: string }) => {
      if (!user || user.role !== 'student') return;
      setAiInitialPrompt({ ...payload, nonce: Date.now() });
      setActiveRoute('ai-assistant');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [user]
  );

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-6">
        <div className="w-full max-w-md space-y-3 text-center">
          <p className="font-display text-lg font-bold text-navy-900">Campus Buddy</p>
          <p className="text-xs text-slate-500">Verifying your campus session...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthPage />;
  }

  const renderPage = () => {
    if (dataLoading && !dashboardData) {
      return <DashboardSkeleton />;
    }

    if (dataError && !dashboardData) {
      return (
        <div className="rounded-xl border border-red-200 bg-white p-8 text-center">
          <AlertCircle className="mx-auto h-6 w-6 text-red-600" />
          <h2 className="mt-3 font-display text-base font-semibold text-navy-900">
            Could not load workspace data
          </h2>
          <p className="mt-1 text-xs text-slate-600">{dataError}</p>
          <button
            type="button"
            onClick={() => void loadOverview()}
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-navy-900 px-4 py-2 text-xs font-semibold text-white hover:bg-navy-800"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Retry</span>
          </button>
        </div>
      );
    }

    if (!dashboardData) {
      return <DashboardSkeleton />;
    }

    // Account & AI Routes
    if (activeRoute === 'ai-assistant' && user.role === 'student') {
      return (
        <AIAssistantPage
          user={user}
          initialPrompt={aiInitialPrompt}
          onClearInitialPrompt={() => setAiInitialPrompt(null)}
        />
      );
    }
    if (activeRoute === 'profile') {
      return <ProfileSettingsPage mode="profile" />;
    }
    if (activeRoute === 'settings' && (user.role === 'student' || user.role === 'admin')) {
      return <ProfileSettingsPage mode="settings" onPreferencesUpdated={loadOverview} />;
    }

    // Role-Isolated Dashboards
    if (activeRoute === 'dashboard') {
      if (dashboardData.role === 'student') {
        return (
          <StudentDashboard
            user={user}
            data={dashboardData}
            onNavigate={handleNavigate}
            onRefresh={loadOverview}
            onNavigateToLocation={handleNavigateToMapLocation}
            onOpenGroup={handleOpenGroup}
            onOpenAiPrompt={handleOpenAiPrompt}
          />
        );
      }
      if (dashboardData.role === 'faculty') {
        return (
          <FacultyDashboard
            user={user}
            data={dashboardData}
            onNavigate={handleNavigate}
            onRefresh={loadOverview}
          />
        );
      }
      return (
        <AdminDashboard
          user={user}
          data={dashboardData}
          onNavigate={handleNavigate}
          onRefresh={loadOverview}
        />
      );
    }

    // Dedicated Purpose-Built Student Modules
    if (dashboardData.role === 'student') {
      if (activeRoute === 'academics') {
        return (
          <AcademicsPage
            data={dashboardData}
            onRefresh={loadOverview}
            onNavigateToLocation={handleNavigateToMapLocation}
            onOpenAiPrompt={handleOpenAiPrompt}
          />
        );
      }
      if (activeRoute === 'attendance') {
        return (
          <AttendancePage
            data={dashboardData}
            onOpenAiPrompt={handleOpenAiPrompt}
          />
        );
      }
      if (activeRoute === 'timetable') {
        return (
          <TimetablePage
            data={dashboardData}
            onRefresh={loadOverview}
            onNavigateToLocation={handleNavigateToMapLocation}
          />
        );
      }
      if (activeRoute === 'noticeboard') {
        return (
          <NoticeboardPage
            data={dashboardData}
            onNavigate={handleNavigate}
            onNavigateToLocation={handleNavigateToMapLocation}
          />
        );
      }
      if (activeRoute === 'groups') {
        return (
          <GroupsPage
            user={user}
            initialGroupId={activeGroupId}
            onSyncOverview={loadOverview}
          />
        );
      }
      if (activeRoute === 'marketplace') {
        return (
          <MarketplacePage
            user={user}
            onOpenSellerChat={handleOpenGroup}
            onSyncOverview={loadOverview}
            onNavigateToLocation={handleNavigateToMapLocation}
          />
        );
      }
      if (activeRoute === 'events') {
        return (
          <EventsPage
            data={dashboardData}
            onRefresh={loadOverview}
            onNavigateToVenue={handleNavigateToMapLocation}
          />
        );
      }
      if (activeRoute === 'lost-found') {
        return (
          <LostFoundPage
            user={user}
            onSyncOverview={loadOverview}
            onNavigateToLocation={handleNavigateToMapLocation}
          />
        );
      }
      if (activeRoute === 'campus-map') {
        return (
          <CampusMapPage
            data={dashboardData}
            initialTarget={mapTarget}
            onClearInitialTarget={() => setMapTarget(null)}
          />
        );
      }
    }

    if (dashboardData.role === 'faculty') {
      if (activeRoute === 'attendance-management') {
        return <FacultyAttendancePage data={dashboardData} onRefresh={loadOverview} />;
      }
      if (activeRoute === 'official-groups') {
        return (
          <GroupsPage
            user={user}
            initialGroupId={activeGroupId}
            onSyncOverview={loadOverview}
          />
        );
      }
    }

    if (dashboardData.role === 'admin' && activeRoute === 'groups-management') {
      return (
        <GroupsPage
          user={user}
          initialGroupId={activeGroupId}
          onSyncOverview={loadOverview}
        />
      );
    }

    // Secondary Role-Authorized Module Pages
    return (
      <ModuleWorkspacePage
        routeId={activeRoute}
        user={user}
        data={dashboardData}
        onNavigate={handleNavigate}
        onRefresh={loadOverview}
      />
    );
  };

  return (
    <AppShell
      activeRoute={activeRoute}
      onNavigate={handleNavigate}
      dashboardData={dashboardData}
      onNavigateToLocation={handleNavigateToMapLocation}
      onOpenGroup={handleOpenGroup}
      onNotificationsRead={loadOverview}
    >
      {renderPage()}
    </AppShell>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <CampusWorkspace />
    </AuthProvider>
  );
}
