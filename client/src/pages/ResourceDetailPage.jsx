import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  MapPin,
  Phone,
  Clock,
  ShieldCheck,
  Navigation,
  ShieldAlert,
  CheckCircle2,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { PublicNavbar } from '../components/layout/PublicNavbar';
import { FrostlineMap } from '../components/map/FrostlineMap';
import { OperatingStatusBadge, VerificationBadge } from '../components/ui/StatusBadge';
import { CardSkeleton } from '../components/ui/Skeletons';
import { CATEGORY_LABELS, formatCenterType, formatRelativeTime } from '../utils/formatters';

export default function ResourceDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();

  const { data, isLoading, error } = useQuery({
    queryKey: ['resource-detail', id],
    queryFn: async () => (await api.get(`/resources/${id}`)).data,
  });

  const center = data?.center;
  const inv = center?.inventory;
  const coords = center?.location?.coordinates;
  const dirUrl = coords
    ? `https://www.openstreetmap.org/directions?to=${coords[1]}%2C${coords[0]}`
    : '#';

  return (
    <div className="min-h-screen bg-glacier-50">
      <PublicNavbar />

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/explore"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-arctic-700 hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Network Map
          </Link>
          <Link
            to={user ? '/dashboard/citizen?newRequest=1' : '/register?role=citizen'}
            className="btn-urgent text-xs"
          >
            <ShieldAlert className="h-3.5 w-3.5" /> Request Emergency Assistance
          </Link>
        </div>

        {isLoading ? (
          <CardSkeleton rows={6} />
        ) : error || !center ? (
          <div className="panel p-8 text-center">
            <h1 className="text-lg font-semibold text-navy-900">Resource Centre Unavailable</h1>
            <p className="mt-1 text-xs text-glacier-500">
              {error?.message || 'This resource centre could not be found or is awaiting approval.'}
            </p>
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-7">
              <div className="panel p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-glacier-100 pb-4">
                  <div>
                    <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-arctic-700">
                      {formatCenterType(center.centerType)}
                    </span>
                    <h1 className="mt-1 text-2xl font-semibold tracking-tight text-navy-900">
                      {center.name}
                    </h1>
                    <p className="mt-1 flex items-center gap-1.5 text-xs text-glacier-600">
                      <MapPin className="h-3.5 w-3.5 shrink-0" />
                      {center.address} • {center.city} ({center.region})
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <OperatingStatusBadge status={center.operatingStatus} />
                    <VerificationBadge
                      status={center.effectiveVerification || center.verificationStatus}
                      isSimulated={center.isSimulated}
                    />
                  </div>
                </div>

                {center.description && (
                  <p className="text-sm leading-relaxed text-glacier-700">{center.description}</p>
                )}

                <div className="grid gap-3 sm:grid-cols-3 text-xs">
                  <div className="rounded-lg bg-glacier-50 p-3">
                    <span className="text-glacier-500">Operating Hours</span>
                    <p className="mt-1 font-semibold text-navy-900">{center.operatingHours}</p>
                  </div>
                  <div className="rounded-lg bg-glacier-50 p-3">
                    <span className="text-glacier-500">Last Verified</span>
                    <p className="mt-1 flex items-center gap-1 font-semibold text-navy-900">
                      <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                      {center.lastVerifiedAt
                        ? formatRelativeTime(center.lastVerifiedAt)
                        : 'Pending verification'}
                    </p>
                  </div>
                  <div className="rounded-lg bg-glacier-50 p-3">
                    <span className="text-glacier-500">Stock Updated</span>
                    <p className="mt-1 flex items-center gap-1 font-semibold text-navy-900">
                      <Clock className="h-3.5 w-3.5 text-arctic-600" />
                      {formatRelativeTime(center.lastUpdatedAt)}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-glacier-100 pt-4 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-medium text-navy-900">
                    <Phone className="h-3.5 w-3.5 text-arctic-600" />
                    Emergency Desk: {center.contactPhone}
                  </span>
                  <a
                    href={dirUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-secondary py-1.5 px-3 text-xs"
                  >
                    <Navigation className="h-3.5 w-3.5 text-arctic-600" />
                    OpenStreetMap Directions
                  </a>
                </div>
              </div>

              <div className="panel p-6 space-y-4">
                <h2 className="text-sm font-semibold text-navy-900">
                  Live Capacity & Winter Supply Stock
                </h2>
                {inv ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {[
                      ['Available Beds', `${inv.bedsAvailable} / ${inv.bedsTotal}`],
                      ['Wool Blankets', inv.blanketsAvailable],
                      ['Warm Clothing Kits', inv.clothingAvailable],
                      ['Hot Meal / Food Packs', inv.foodPacksAvailable],
                      ['Drinking Water Units', inv.waterUnitsAvailable],
                      ['Portable Heating Units', inv.heatingUnitsAvailable],
                      ['Cold-Care Medical Kits', inv.medicalKitsAvailable],
                      ['Reserved Beds (Locked)', inv.bedsReserved || 0],
                    ].map(([label, val]) => (
                      <div
                        key={label}
                        className="flex items-center justify-between rounded-lg border border-glacier-200 bg-glacier-50/70 px-3.5 py-2.5 text-xs"
                      >
                        <span className="text-glacier-700">{label}</span>
                        <span className="font-mono font-bold text-navy-900">{val}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-glacier-500">No inventory metrics published yet.</p>
                )}

                {center.amenities?.length > 0 && (
                  <div className="border-t border-glacier-100 pt-4">
                    <p className="mb-2 text-xs font-semibold text-navy-900">Facility Amenities</p>
                    <div className="flex flex-wrap gap-2">
                      {center.amenities.map((a) => (
                        <span
                          key={a}
                          className="inline-flex items-center gap-1 rounded-md border border-glacier-200 bg-white px-2.5 py-1 text-xs text-glacier-700"
                        >
                          <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                          {a}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {center.supportedCategories?.length > 0 && (
                  <div className="border-t border-glacier-100 pt-4">
                    <p className="mb-2 text-xs font-semibold text-navy-900">Supported Assistance Types</p>
                    <div className="flex flex-wrap gap-2">
                      {center.supportedCategories.map((cat) => (
                        <span
                          key={cat}
                          className="rounded-md bg-arctic-50 px-2.5 py-1 text-xs font-medium text-arctic-700"
                        >
                          {CATEGORY_LABELS[cat] || cat}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-4 lg:col-span-5">
              <FrostlineMap
                height="420px"
                center={coords ? [coords[1], coords[0]] : [44.9778, -93.265]}
                zoom={14}
                centers={[center]}
              />
              <div className="panel p-4 text-xs text-glacier-600">
                {center.isSimulated
                  ? 'Note: This facility is part of the Frostline simulated demonstration dataset and does not represent a live municipal shelter.'
                  : 'Verified data is maintained directly by the registered facility provider and reviewed by regional coordinators.'}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
