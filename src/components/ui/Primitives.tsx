import React from 'react';
import {
  BarChart3,
  BellRing,
  BookOpen,
  Building2,
  CalendarCheck,
  CalendarDays,
  Clock,
  FileSpreadsheet,
  GraduationCap,
  LayoutDashboard,
  LineChart,
  MapPin,
  Megaphone,
  SearchCheck,
  Settings,
  ShieldAlert,
  ShoppingBag,
  Sparkles,
  UserCircle,
  Users,
} from 'lucide-react';
import type { NavItemConfig } from '../../config/navigation';

export function NavIcon({ name, className = 'h-4 w-4' }: { name: NavItemConfig['iconName']; className?: string }) {
  const icons = {
    LayoutDashboard,
    BookOpen,
    CalendarCheck,
    Clock,
    Users,
    ShoppingBag,
    CalendarDays,
    SearchCheck,
    BellRing,
    Sparkles,
    UserCircle,
    Settings,
    GraduationCap,
    FileSpreadsheet,
    BarChart3,
    Megaphone,
    Building2,
    ShieldAlert,
    LineChart,
    MapPin,
  };
  const IconComp = icons[name] ?? LayoutDashboard;
  return <IconComp className={className} aria-hidden="true" />;
}

interface StatCardProps {
  label: string;
  value: string | number;
  detail: string;
  tone?: 'default' | 'positive' | 'warning' | 'danger' | 'accent';
  onClick?: () => void;
}

export function StatCard({ label, value, detail, tone = 'default', onClick }: StatCardProps) {
  const detailColor = {
    default: 'text-slate-500',
    positive: 'text-emerald-700',
    warning: 'text-amber-700',
    danger: 'text-red-700',
    accent: 'text-electric-600',
  }[tone];

  const baseClass =
    'flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 text-left transition-colors duration-150';

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`${baseClass} hover:border-slate-300 hover:bg-slate-50/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric-600`}
      >
        <span className="text-xs font-medium text-slate-500">{label}</span>
        <span className="mt-2 font-display text-2xl font-bold tracking-tight text-navy-900 tabular-nums">
          {value}
        </span>
        <span className={`mt-2 text-xs font-medium ${detailColor}`}>{detail}</span>
      </button>
    );
  }

  return (
    <div className={baseClass}>
      <span className="text-xs font-medium text-slate-500">{label}</span>
      <span className="mt-2 font-display text-2xl font-bold tracking-tight text-navy-900 tabular-nums">
        {value}
      </span>
      <span className={`mt-2 text-xs font-medium ${detailColor}`}>{detail}</span>
    </div>
  );
}

interface SectionPanelProps {
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}

export function SectionPanel({
  title,
  subtitle,
  actionLabel,
  onAction,
  children,
  className = '',
  bodyClassName = '',
}: SectionPanelProps) {
  return (
    <section className={`rounded-xl border border-slate-200 bg-white ${className}`}>
      <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4">
        <div className="min-w-0">
          <h2 className="font-display text-base font-semibold text-navy-900">{title}</h2>
          {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
        </div>
        {actionLabel && onAction && (
          <button
            type="button"
            onClick={onAction}
            className="shrink-0 whitespace-nowrap text-xs font-medium text-electric-600 hover:text-navy-900 transition-colors focus-visible:outline-none focus-visible:underline"
          >
            {actionLabel}
          </button>
        )}
      </div>
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      <p className="font-display text-sm font-semibold text-navy-900">{title}</p>
      <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-slate-500">{description}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-4 rounded-lg bg-navy-900 px-4 py-2 text-xs font-medium text-white hover:bg-navy-800 transition-colors whitespace-nowrap"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="space-y-6 animate-pulse" aria-busy="true" aria-label="Loading campus workspace">
      <div className="h-20 rounded-xl border border-slate-200 bg-white" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((idx) => (
          <div key={idx} className="h-28 rounded-xl border border-slate-200 bg-white" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="h-80 rounded-xl border border-slate-200 bg-white lg:col-span-8" />
        <div className="h-80 rounded-xl border border-slate-200 bg-white lg:col-span-4" />
      </div>
    </div>
  );
}
