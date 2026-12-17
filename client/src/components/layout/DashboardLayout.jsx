import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Snowflake,
  LayoutDashboard,
  MapPin,
  BarChart3,
  LogOut,
  Menu,
  X,
  Wifi,
  WifiOff,
  ShieldAlert,
  Settings,
  Truck,
  Building2,
  User,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import { NotificationBell } from '../ui/NotificationBell';
import { ROLE_DASHBOARD_PATH } from '../../utils/formatters';

export function DashboardLayout({ title, subtitle, actionSlot, children }) {
  const { user, logout } = useAuth();
  const { connected } = useSocket();
  const navigate = useNavigate();
  const [mobileMenu, setMobileMenu] = useState(false);

  const dashboardHome = ROLE_DASHBOARD_PATH[user?.role] || '/dashboard/citizen';

  const navItems = [
    { to: dashboardHome, label: 'Operations Workspace', icon: LayoutDashboard, end: true },
    { to: '/explore', label: 'Network Map', icon: MapPin, end: true },
    { to: '/analytics', label: 'Analytics & Impact', icon: BarChart3, end: true },
    { to: '/settings', label: 'Settings & Profile', icon: Settings, end: true },
  ];

  const adminRoleViews =
    user?.role === 'admin'
      ? [
          { to: '/dashboard/citizen', label: 'Citizen Console', icon: User },
          { to: '/dashboard/volunteer', label: 'Volunteer Console', icon: Truck },
          { to: '/dashboard/provider', label: 'Provider Console', icon: Building2 },
        ]
      : [];

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-glacier-50 text-glacier-900 lg:flex">
      <aside className="hidden w-64 shrink-0 flex-col border-r border-navy-800 bg-navy-900 text-slate-200 lg:flex">
        <div className="flex h-16 items-center gap-2.5 border-b border-white/10 px-5">
          <Link to="/" className="flex items-center gap-2.5" title="Go to Frostline Homepage">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-500 to-blue-600 text-white">
              <Snowflake className="h-4 w-4" />
            </div>
            <div>
              <span className="block text-sm font-bold tracking-tight text-white">Frostline</span>
              <span className="block text-[10px] font-medium uppercase tracking-widest text-arctic-200">
                {user?.role} Console
              </span>
            </div>
          </Link>
        </div>

        <nav className="flex-1 space-y-1 p-3 overflow-y-auto">
          <p className="px-3 pb-1 pt-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Navigation
          </p>
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                    isActive
                      ? 'bg-white/15 text-white shadow-subtle'
                      : 'text-slate-300 hover:bg-white/5 hover:text-white'
                  }`
                }
              >
                <Icon className="h-4 w-4 text-arctic-200" />
                {item.label}
              </NavLink>
            );
          })}

          {adminRoleViews.length > 0 && (
            <div className="pt-4">
              <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Coordinator Views
              </p>
              {adminRoleViews.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) =>
                      `flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition ${
                        isActive
                          ? 'bg-white/15 text-white'
                          : 'text-slate-300 hover:bg-white/5 hover:text-white'
                      }`
                    }
                  >
                    <Icon className="h-3.5 w-3.5 text-cyan-300" />
                    {item.label}
                  </NavLink>
                );
              })}
            </div>
          )}
        </nav>

        <div className="border-t border-white/10 p-4 space-y-3">
          <Link
            to="/dashboard/citizen?newRequest=1"
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-urgent-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-urgent-700"
          >
            <ShieldAlert className="h-3.5 w-3.5" />
            Quick Emergency Request
          </Link>

          <div className="flex items-center justify-between rounded-lg bg-navy-800 px-3 py-2 text-xs">
            <span className="text-slate-300">Live Sync</span>
            <span
              className={`inline-flex items-center gap-1 font-medium ${
                connected ? 'text-emerald-400' : 'text-amber-400'
              }`}
            >
              {connected ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
              {connected ? 'Connected' : 'Reconnecting'}
            </span>
          </div>

          <div className="flex items-center justify-between pt-1">
            <Link to="/settings" className="min-w-0 hover:opacity-85">
              <p className="truncate text-xs font-semibold text-white">{user?.name}</p>
              <p className="truncate text-[11px] text-slate-400">{user?.email}</p>
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
              title="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-glacier-200 bg-white/95 backdrop-blur-md">
          <div className="flex h-16 items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenu((v) => !v)}
                className="rounded-lg border border-glacier-200 p-2 text-glacier-700 lg:hidden"
                aria-label="Open menu"
              >
                {mobileMenu ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
              </button>
              <div className="min-w-0">
                <h1 className="truncate text-base font-semibold text-navy-900 sm:text-lg">
                  {title}
                </h1>
                {subtitle && (
                  <p className="hidden truncate text-xs text-glacier-500 sm:block">{subtitle}</p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              {actionSlot}
              <NotificationBell />
            </div>
          </div>

          {mobileMenu && (
            <div className="border-t border-glacier-200 bg-navy-900 px-4 py-3 text-slate-200 lg:hidden">
              <div className="flex flex-col gap-1.5">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.end}
                      onClick={() => setMobileMenu(false)}
                      className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium hover:bg-white/10"
                    >
                      <Icon className="h-4 w-4 text-arctic-200" />
                      {item.label}
                    </NavLink>
                  );
                })}
                <Link
                  to="/dashboard/citizen?newRequest=1"
                  onClick={() => setMobileMenu(false)}
                  className="mt-1 flex items-center gap-2 rounded-lg bg-urgent-600 px-3 py-2 text-sm font-semibold text-white"
                >
                  <ShieldAlert className="h-4 w-4" />
                  Quick Emergency Request
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="mt-1 flex items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-rose-300 hover:bg-white/10"
                >
                  <LogOut className="h-4 w-4" />
                  Sign Out ({user?.name})
                </button>
              </div>
            </div>
          )}
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
