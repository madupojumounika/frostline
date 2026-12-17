import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Menu, X, Snowflake, ShieldAlert, ArrowRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ROLE_DASHBOARD_PATH } from '../../utils/formatters';

export function PublicNavbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user } = useAuth();
  const navigate = useNavigate();

  const handleGetHelp = () => {
    if (user) {
      navigate('/dashboard/citizen?newRequest=1');
    } else {
      navigate('/emergency-help');
    }
  };

  return (
    <header className="sticky top-0 z-40 border-b border-glacier-200/80 bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link to="/" className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-navy-900 text-arctic-200 shadow-subtle">
            <Snowflake className="h-4 w-4" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-base font-bold tracking-tight text-navy-900">Frostline</span>
          </div>
        </Link>

        <nav className="hidden items-center gap-7 text-sm font-medium text-glacier-700 lg:flex">
          <a href="/#how-it-works" className="transition hover:text-navy-900">
            Workflow
          </a>
          <a href="/#network" className="transition hover:text-navy-900">
            Resource Network
          </a>
          <a href="/#matching" className="transition hover:text-navy-900">
            Matching Engine
          </a>
          <a href="/#impact" className="transition hover:text-navy-900">
            Impact
          </a>
          <Link to="/explore" className="transition hover:text-navy-900">
            Live Map
          </Link>
        </nav>

        <div className="hidden items-center gap-3 md:flex">
          {user ? (
            <Link
              to={ROLE_DASHBOARD_PATH[user.role] || '/dashboard/citizen'}
              className="btn-primary"
            >
              Open Workspace
              <ArrowRight className="h-4 w-4" />
            </Link>
          ) : (
            <>
              <Link to="/login" className="btn-secondary">
                Sign In
              </Link>
              <button type="button" onClick={handleGetHelp} className="btn-urgent">
                <ShieldAlert className="h-4 w-4" />
                Get Emergency Help
              </button>
            </>
          )}
        </div>

        <button
          type="button"
          className="rounded-lg p-2 text-glacier-700 hover:bg-glacier-100 md:hidden"
          onClick={() => setMobileOpen((v) => !v)}
          aria-label="Toggle navigation menu"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="border-t border-glacier-200 bg-white px-4 py-4 md:hidden">
          <div className="flex flex-col gap-3 text-sm font-medium text-glacier-700">
            <a href="/#how-it-works" onClick={() => setMobileOpen(false)}>
              Workflow
            </a>
            <a href="/#network" onClick={() => setMobileOpen(false)}>
              Resource Network
            </a>
            <a href="/#matching" onClick={() => setMobileOpen(false)}>
              Matching Engine
            </a>
            <a href="/#impact" onClick={() => setMobileOpen(false)}>
              Impact
            </a>
            <Link to="/explore" onClick={() => setMobileOpen(false)}>
              Live Map
            </Link>
            <div className="mt-2 flex flex-col gap-2 border-t border-glacier-100 pt-3">
              {user ? (
                <Link
                  to={ROLE_DASHBOARD_PATH[user.role] || '/dashboard/citizen'}
                  className="btn-primary w-full"
                >
                  Open Workspace
                </Link>
              ) : (
                <>
                  <Link to="/login" className="btn-secondary w-full">
                    Sign In
                  </Link>
                  <button type="button" onClick={handleGetHelp} className="btn-urgent w-full">
                    Get Emergency Help
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
