import { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { MapPin, ShieldCheck, Phone, Clock, AlertCircle, ArrowLeft } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { PublicNavbar } from '../components/layout/PublicNavbar';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { FrostlineMap } from '../components/map/FrostlineMap';
import { OperatingStatusBadge, VerificationBadge } from '../components/ui/StatusBadge';
import { CardSkeleton } from '../components/ui/Skeletons';
import { formatCenterType, formatRelativeTime, getEffectiveVerification } from '../utils/formatters';

export default function ExploreMapPage() {
  const { user } = useAuth();
  const [cityFilter, setCityFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedItem, setSelectedItem] = useState(null);

  const { data, isLoading } = useQuery({
    queryKey: ['public-overview'],
    queryFn: async () => (await api.get('/public/overview')).data,
  });

  const centers = useMemo(() => {
    const list = data?.centers || [];
    return list.filter((c) => {
      if (cityFilter !== 'all' && c.city !== cityFilter) return false;
      if (statusFilter !== 'all' && c.operatingStatus !== statusFilter) return false;
      return true;
    });
  }, [data, cityFilter, statusFilter]);

  const cities = useMemo(() => {
    const set = new Set((data?.centers || []).map((c) => c.city).filter(Boolean));
    return Array.from(set);
  }, [data]);

  const content = (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          {!user && (
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-arctic-700 hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Overview
            </Link>
          )}
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-navy-900">
            Winter Resource Network Explorer
          </h1>
          <p className="text-xs text-glacier-500">
            Simulated demonstration centres & anonymized demand zones. Private citizen addresses and contacts are never shown here.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={cityFilter}
            onChange={(e) => setCityFilter(e.target.value)}
            className="input-field w-40 py-2 text-xs"
          >
            <option value="all">All Cities</option>
            {cities.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="input-field w-40 py-2 text-xs"
          >
            <option value="all">All Statuses</option>
            <option value="open">Open</option>
            <option value="limited">Limited</option>
            <option value="full">Full</option>
          </select>
        </div>
      </div>

        <div className="grid gap-5 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-5 max-h-[600px] overflow-y-auto pr-1">
            {isLoading ? (
              <>
                <CardSkeleton />
                <CardSkeleton />
              </>
            ) : (
              centers.map((center) => (
                <button
                  key={center._id}
                  type="button"
                  onClick={() => setSelectedItem({ type: 'center', data: center })}
                  className={`panel w-full p-4 text-left transition hover:border-arctic-500 ${
                    selectedItem?.data?._id === center._id ? 'border-navy-900 ring-1 ring-navy-900' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-navy-900">{center.name}</p>
                      <p className="mt-0.5 text-xs text-glacier-500">
                        {formatCenterType(center.centerType)} • {center.address}
                      </p>
                    </div>
                    <OperatingStatusBadge status={center.operatingStatus} />
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <VerificationBadge
                      status={getEffectiveVerification(center)}
                      isSimulated={center.isSimulated}
                    />
                    <span className="inline-flex items-center gap-1 text-[11px] text-glacier-500">
                      <Clock className="h-3 w-3" />
                      Updated {formatRelativeTime(center.lastUpdatedAt)}
                    </span>
                  </div>

                  {center.inventory && (
                    <div className="mt-3 grid grid-cols-3 gap-2 border-t border-glacier-100 pt-2.5 text-xs">
                      <div>
                        <span className="text-glacier-500">Beds:</span>{' '}
                        <strong className="font-mono text-navy-900">
                          {center.inventory.bedsAvailable}
                        </strong>
                      </div>
                      <div>
                        <span className="text-glacier-500">Blankets:</span>{' '}
                        <strong className="font-mono text-navy-900">
                          {center.inventory.blanketsAvailable}
                        </strong>
                      </div>
                      <div>
                        <span className="text-glacier-500">Meals:</span>{' '}
                        <strong className="font-mono text-navy-900">
                          {center.inventory.foodPacksAvailable}
                        </strong>
                      </div>
                    </div>
                  )}
                </button>
              ))
            )}
          </div>

          <div className="space-y-4 lg:col-span-7">
            <FrostlineMap
              height="440px"
              centers={centers}
              anonymizedZones={data?.anonymizedDemandZones || []}
              onSelectItem={setSelectedItem}
            />

            {selectedItem?.type === 'center' && (
              <div className="panel p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-navy-900">
                      {selectedItem.data.name}
                    </h2>
                    <p className="mt-0.5 flex items-center gap-1.5 text-xs text-glacier-500">
                      <MapPin className="h-3.5 w-3.5" />
                      {selectedItem.data.address} ({selectedItem.data.region})
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <OperatingStatusBadge status={selectedItem.data.operatingStatus} />
                    <VerificationBadge
                      status={getEffectiveVerification(selectedItem.data)}
                      isSimulated={selectedItem.data.isSimulated}
                    />
                  </div>
                </div>
                <div className="mt-4 grid gap-3 text-xs sm:grid-cols-3">
                  <div className="rounded-lg bg-glacier-50 p-3">
                    <span className="text-glacier-500">Operating Hours</span>
                    <p className="mt-1 font-medium text-navy-900">
                      {selectedItem.data.operatingHours}
                    </p>
                  </div>
                  <div className="rounded-lg bg-glacier-50 p-3">
                    <span className="text-glacier-500">Last Verified</span>
                    <p className="mt-1 flex items-center gap-1 font-medium text-navy-900">
                      <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                      {selectedItem.data.lastVerifiedAt
                        ? formatRelativeTime(selectedItem.data.lastVerifiedAt)
                        : 'Pending verification'}
                    </p>
                  </div>
                  <div className="rounded-lg bg-glacier-50 p-3">
                    <span className="text-glacier-500">Emergency Desk</span>
                    <p className="mt-1 flex items-center gap-1 font-medium text-navy-900">
                      <Phone className="h-3.5 w-3.5 text-arctic-600" />
                      {selectedItem.data.contactPhone || 'On file'}
                    </p>
                  </div>
                </div>
                <div className="mt-4 flex justify-end">
                  <Link
                    to={`/resources/${selectedItem.data._id}`}
                    className="btn-primary py-2 px-4 text-xs"
                  >
                    View Full Resource Dossier & Stock →
                  </Link>
                </div>
              </div>
            )}

            {selectedItem?.type === 'zone' && (
              <div className="panel flex items-center gap-3 p-4 text-xs text-glacier-700">
                <AlertCircle className="h-4 w-4 text-urgent-600 shrink-0" />
                <span>
                  Anonymized {selectedItem.data.urgency} demand zone ({selectedItem.data.category?.replace('_', ' ')}) in {selectedItem.data.city}. Exact locations are hidden on the public map for safety.
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
  );

  if (user) {
    return (
      <DashboardLayout
        title="Network Map Explorer"
        subtitle="Explore verified warming shelters, supply stocks, and anonymized demand zones."
      >
        {content}
      </DashboardLayout>
    );
  }

  return (
    <div className="min-h-screen bg-glacier-50">
      <PublicNavbar />
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">{content}</main>
    </div>
  );
}
