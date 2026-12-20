import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Cpu,
  MapPin,
  CheckCircle2,
  RefreshCw,
  Building2,
  Truck,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { FrostlineMap } from '../components/map/FrostlineMap';
import { WorkflowStepper } from '../components/ui/WorkflowStepper';
import { UrgencyBadge, RequestStatusBadge, VerificationBadge } from '../components/ui/StatusBadge';
import { CardSkeleton } from '../components/ui/Skeletons';
import {
  CATEGORY_LABELS,
  ROLE_DASHBOARD_PATH,
  formatRelativeTime,
  getEffectiveVerification,
} from '../utils/formatters';

export default function RequestDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const { addToast } = useToast();
  const queryClient = useQueryClient();

  const { data, isLoading, error } = useQuery({
    queryKey: ['request-detail', id],
    queryFn: async () => (await api.get(`/requests/${id}`)).data,
  });

  const rematchMutation = useMutation({
    mutationFn: () => api.post(`/requests/${id}/match`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['request-detail', id] });
      addToast({ title: 'Matching Engine Re-Evaluated', variant: 'success' });
    },
    onError: (err) => addToast({ title: 'Match Failed', message: err.message, variant: 'error' }),
  });

  const confirmResolutionMutation = useMutation({
    mutationFn: () =>
      api.patch(`/requests/${id}/status`, {
        status: 'resolved',
        confirmedByCitizen: user?.role === 'citizen',
        notes: 'Confirmed resolved from Request Tracking view.',
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['request-detail', id] });
      queryClient.invalidateQueries({ queryKey: ['requests'] });
      addToast({ title: 'Request Marked Resolved', variant: 'success' });
    },
    onError: (err) => addToast({ title: 'Update Failed', message: err.message, variant: 'error' }),
  });

  const reqDoc = data?.request;
  const activeCenter = reqDoc?.assignedCenterId || reqDoc?.recommendedCenterId;
  const mapCenters = activeCenter ? [activeCenter] : [];
  const mapCenter = reqDoc?.location?.coordinates
    ? [reqDoc.location.coordinates[1], reqDoc.location.coordinates[0]]
    : [44.9778, -93.265];
  const attachmentQuery = useQuery({
    queryKey: ['request-attachment', id, reqDoc?.attachmentKey],
    queryFn: async () => {
      const { data: meta } = await api.get(`/requests/${id}/attachment`);
      if (meta?.provider === 'local' || meta?.url?.startsWith('/api/')) {
        const binaryRes = await api.get(`/requests/${id}/attachment`, {
          params: { download: 1 },
          responseType: 'blob',
        });
        return {
          ...meta,
          objectUrl: URL.createObjectURL(binaryRes.data),
        };
      }
      return meta;
    },
    enabled: Boolean(reqDoc?.attachmentKey),
    staleTime: 60 * 1000,
  });

  useEffect(() => {
    const objectUrl = attachmentQuery.data?.objectUrl;
    return () => {
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [attachmentQuery.data?.objectUrl]);

  const attachmentSrc = attachmentQuery.data?.objectUrl || attachmentQuery.data?.url || null;

  return (
    <DashboardLayout
      title={reqDoc ? `Request ${reqDoc.referenceCode}` : 'Request Tracking'}
      subtitle="End-to-end status telemetry, weighted matching rationale, and dispatch coordinates."
      actionSlot={
        <Link
          to={ROLE_DASHBOARD_PATH[user?.role] || '/dashboard/citizen'}
          className="btn-secondary text-xs"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Console
        </Link>
      }
    >
      {isLoading ? (
        <CardSkeleton rows={6} />
      ) : error || !reqDoc ? (
        <div className="panel p-8 text-center text-xs text-rose-700">
          {error?.message || 'Emergency request not found or inaccessible.'}
        </div>
      ) : (
        <div className="space-y-6">
          <div className="panel p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-glacier-100 pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-lg font-bold text-navy-900">
                    {reqDoc.referenceCode}
                  </span>
                  <UrgencyBadge urgency={reqDoc.urgency} />
                  <RequestStatusBadge status={reqDoc.status} />
                </div>
                <p className="mt-1 text-sm font-medium text-navy-900">
                  {CATEGORY_LABELS[reqDoc.category]} • {reqDoc.peopleCount} person(s)
                </p>
                <p className="mt-0.5 flex items-center gap-1.5 text-xs text-glacier-600">
                  <MapPin className="h-3.5 w-3.5" />
                  {reqDoc.location?.address} ({reqDoc.location?.city}, {reqDoc.location?.region})
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {['citizen', 'admin'].includes(user?.role) &&
                  !['resolved', 'cancelled'].includes(reqDoc.status) && (
                    <button
                      type="button"
                      onClick={() => rematchMutation.mutate()}
                      disabled={rematchMutation.isPending}
                      className="btn-secondary text-xs"
                    >
                      <RefreshCw className="h-3.5 w-3.5" /> Re-Evaluate Match
                    </button>
                  )}
                {['citizen', 'admin'].includes(user?.role) &&
                  !['resolved', 'cancelled'].includes(reqDoc.status) && (
                  <button
                    type="button"
                    onClick={() => confirmResolutionMutation.mutate()}
                    disabled={confirmResolutionMutation.isPending}
                    className="btn-primary text-xs"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Confirm Resolved
                  </button>
                )}
              </div>
            </div>

            <WorkflowStepper status={reqDoc.status} />

            <div className="grid gap-4 pt-2 sm:grid-cols-3 text-xs">
              <div className="rounded-lg bg-glacier-50 p-3.5">
                <span className="text-glacier-500">Submitted</span>
                <p className="mt-1 font-semibold text-navy-900">
                  {formatRelativeTime(reqDoc.createdAt)}
                </p>
              </div>
              <div className="rounded-lg bg-glacier-50 p-3.5">
                <span className="text-glacier-500">Contact</span>
                <p className="mt-1 font-semibold text-navy-900">
                  {reqDoc.contactName} • {reqDoc.contactPhone}
                </p>
              </div>
              <div className="rounded-lg bg-glacier-50 p-3.5">
                <span className="text-glacier-500">Description</span>
                <p className="mt-1 text-navy-900">{reqDoc.description}</p>
              </div>
            </div>
            {reqDoc.attachmentKey && (
              <div className="rounded-lg border border-glacier-200 p-3 text-xs">
                <p className="font-semibold text-navy-900">Emergency evidence</p>
                {attachmentQuery.isLoading ? (
                  <p className="mt-2 text-glacier-500">Loading authorized evidence...</p>
                ) : attachmentQuery.error ? (
                  <p className="mt-2 text-rose-700">Evidence could not be authorized.</p>
                ) : attachmentSrc ? (
                  <img
                    src={attachmentSrc}
                    alt="Emergency evidence"
                    className="mt-2 max-h-64 w-full rounded-lg object-contain"
                  />
                ) : null}
              </div>
            )}
            {reqDoc.aiClassification && (
              <div className={`rounded-lg border p-3.5 text-xs ${
                reqDoc.aiClassification.needsHumanReview
                  ? 'border-amber-300 bg-amber-50'
                  : 'border-arctic-200 bg-arctic-50/40'
              }`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-navy-900">
                    AI request classification
                  </span>
                  <span className="rounded bg-white px-2 py-1 font-mono text-[10px] uppercase text-glacier-600">
                    {reqDoc.aiClassification.source}
                  </span>
                </div>
                <p className="mt-1 text-glacier-700">
                  {reqDoc.aiClassification.summary || 'No classification summary available.'}
                </p>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {reqDoc.aiClassification.category && (
                    <p><span className="font-semibold">Category:</span> {CATEGORY_LABELS[reqDoc.aiClassification.category] || reqDoc.aiClassification.category}</p>
                  )}
                  {reqDoc.aiClassification.severity && (
                    <p><span className="font-semibold">Advisory severity:</span> {reqDoc.aiClassification.severity}</p>
                  )}
                  {reqDoc.aiClassification.responsePriority && (
                    <p><span className="font-semibold">Priority:</span> {reqDoc.aiClassification.responsePriority}</p>
                  )}
                  {reqDoc.aiClassification.priority && (
                    <p><span className="font-semibold">AI priority:</span> {reqDoc.aiClassification.priority}</p>
                  )}
                  {reqDoc.aiClassification.suggestedDepartment && (
                    <p><span className="font-semibold">Suggested department:</span> {reqDoc.aiClassification.suggestedDepartment}</p>
                  )}
                  {typeof reqDoc.aiClassification.confidence === 'number' && (
                    <p><span className="font-semibold">Confidence:</span> {Math.round(reqDoc.aiClassification.confidence * 100)}%</p>
                  )}
                </div>
                {reqDoc.aiClassification.requiredResources?.length > 0 && (
                  <p className="mt-2">
                    <span className="font-semibold">Required resources:</span>{' '}
                    {reqDoc.aiClassification.requiredResources.join(', ')}
                  </p>
                )}
                {reqDoc.aiClassification.recommendedAction && (
                  <p className="mt-2">
                    <span className="font-semibold">Recommended response:</span>{' '}
                    {reqDoc.aiClassification.recommendedAction}
                  </p>
                )}
                {reqDoc.aiClassification.needsHumanReview && (
                  <p className="mt-1 font-semibold text-amber-800">
                    Human review required. Emergency services have not been contacted.
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-6">
              <div className="panel p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-arctic-700">
                    <Cpu className="h-4 w-4" /> Intelligent Match Evaluation
                  </span>
                  {reqDoc.matchScore && (
                    <span className="rounded bg-navy-900 px-2 py-0.5 font-mono text-xs font-semibold text-white">
                      Score {reqDoc.matchScore}/100
                    </span>
                  )}
                </div>
                <p className="text-xs leading-relaxed text-glacier-700">
                  {reqDoc.matchExplanation || 'Awaiting matching evaluation.'}
                </p>

                {reqDoc.matchBreakdown && (
                  <div className="grid grid-cols-3 gap-2 rounded-lg bg-glacier-50 p-3 font-mono text-[11px] text-navy-900">
                    <div>Capacity: {reqDoc.matchBreakdown.capacity}/32</div>
                    <div>Distance: {reqDoc.matchBreakdown.distance}/24</div>
                    <div>Verify: {reqDoc.matchBreakdown.verification}/16</div>
                    <div>Suitability: {reqDoc.matchBreakdown.suitability}/14</div>
                    <div>Freshness: {reqDoc.matchBreakdown.freshness}/8</div>
                    <div>Volunteers: {reqDoc.matchBreakdown.volunteerCoverage}/6</div>
                  </div>
                )}

                {activeCenter && (() => {
                  const activeVerification = getEffectiveVerification(activeCenter);
                  return (
                    <div className="rounded-xl border border-arctic-200 bg-arctic-50/40 p-4 text-xs space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-navy-900">
                          <Building2 className="h-4 w-4 text-arctic-700" />
                          {reqDoc.assignedCenterId ? 'Assigned Center' : 'Recommended Center'}
                        </span>
                        <Link
                          to={`/resources/${activeCenter._id}`}
                          className="font-semibold text-arctic-700 hover:underline"
                        >
                          Inspect Center →
                        </Link>
                      </div>
                      <p className="text-sm font-semibold text-navy-900">
                        {activeCenter.name}
                      </p>
                      <p className="text-glacier-600">{activeCenter.address}</p>
                      <div className="flex flex-wrap items-center gap-2">
                        <VerificationBadge
                          status={activeVerification}
                          isSimulated={activeCenter.isSimulated}
                        />
                        {activeCenter.lastUpdatedAt && (
                          <span className="text-[11px] text-glacier-500">
                            Stock updated {formatRelativeTime(activeCenter.lastUpdatedAt)}
                          </span>
                        )}
                      </div>
                      {activeVerification !== 'verified' && (
                        <p className="rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-900">
                          Match score does not guarantee live availability because this center&apos;s inventory is {activeVerification === 'outdated' ? 'overdue (>12h)' : 'unverified'}.
                        </p>
                      )}
                    </div>
                  );
                })()}

                {reqDoc.alternativeCenters?.length > 0 && (
                  <div className="space-y-1.5 pt-2 text-xs">
                    <p className="font-semibold text-navy-900">Alternative Backup Resources</p>
                    {reqDoc.alternativeCenters.map((alt, idx) => (
                      <div
                        key={alt.centerId || idx}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-glacier-200 px-3 py-2"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-navy-900">{alt.centerName}</span>
                          <VerificationBadge status={alt.verificationStatus || 'unverified'} />
                        </div>
                        <span className="font-mono text-[11px] text-glacier-600">
                          {alt.distanceKm} km • Score {alt.matchScore}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="panel p-5 text-xs space-y-2">
                <p className="inline-flex items-center gap-1.5 font-semibold text-navy-900">
                  <Truck className="h-4 w-4 text-arctic-700" /> Assigned Responder
                </p>
                {reqDoc.assignedVolunteerId ? (
                  <div className="rounded-lg bg-glacier-50 p-3">
                    <p className="font-semibold text-navy-900">
                      {reqDoc.assignedVolunteerId.userId?.name}
                    </p>
                    <p className="text-glacier-600 capitalize">
                      Vehicle: {reqDoc.assignedVolunteerId.vehicleType?.replace('_', ' ')} • Status:{' '}
                      {reqDoc.assignedVolunteerId.availabilityStatus}
                    </p>
                  </div>
                ) : (
                  <p className="text-glacier-500">No volunteer assigned yet.</p>
                )}

                {reqDoc.resolutionNotes && (
                  <div className="border-t border-glacier-100 pt-2.5">
                    <span className="font-semibold text-navy-900">Resolution Notes: </span>
                    <span className="text-glacier-700">{reqDoc.resolutionNotes}</span>
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-6">
              <FrostlineMap
                height="440px"
                center={mapCenter}
                zoom={13}
                requests={[reqDoc]}
                centers={mapCenters}
              />
              {reqDoc.statusTimeline?.length > 0 && (
                <div className="panel mt-4 p-5 text-xs">
                  <p className="font-semibold text-navy-900">Status timeline</p>
                  <div className="mt-3 space-y-2">
                    {[...reqDoc.statusTimeline].reverse().map((entry, index) => (
                      <div
                        key={`${entry.status}-${entry.at}-${index}`}
                        className="flex items-start justify-between gap-3 border-b border-glacier-100 pb-2 last:border-0"
                      >
                        <div>
                          <p className="font-semibold capitalize text-navy-900">
                            {entry.status.replace('_', ' ')}
                          </p>
                          {entry.note && (
                            <p className="mt-0.5 text-glacier-600">{entry.note}</p>
                          )}
                        </div>
                        <p className="shrink-0 text-glacier-500">
                          {formatRelativeTime(entry.at)}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
