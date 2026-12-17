import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  XCircle,
  Navigation,
  PlayCircle,
  Truck,
  Power,
  ShieldCheck,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { FrostlineMap } from '../components/map/FrostlineMap';
import { UrgencyBadge, RequestStatusBadge } from '../components/ui/StatusBadge';
import { EmptyState } from '../components/ui/EmptyState';
import { CardSkeleton } from '../components/ui/Skeletons';
import { CATEGORY_LABELS, formatRelativeTime } from '../utils/formatters';

export default function VolunteerDashboard() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const queryClient = useQueryClient();
  const [declineReason, setDeclineReason] = useState('');
  const [declineTargetId, setDeclineTargetId] = useState(null);
  const [progressNote, setProgressNote] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['volunteer-dashboard'],
    queryFn: async () => (await api.get('/volunteers/me/dashboard')).data,
  });

  const toggleAvailability = useMutation({
    mutationFn: (nextStatus) =>
      api.patch('/volunteers/me/profile', { availabilityStatus: nextStatus }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['volunteer-dashboard'] });
      addToast({
        title: `Status: ${res.data.profile.availabilityStatus.toUpperCase()}`,
        variant: 'success',
      });
    },
    onError: (err) => {
      addToast({ title: 'Status Update Blocked', message: err.message, variant: 'error' });
    },
  });

  const assignmentMutation = useMutation({
    mutationFn: ({ assignmentId, action, body }) =>
      api.post(`/volunteers/assignments/${assignmentId}/${action}`, body || {}),
    onSuccess: (res, vars) => {
      queryClient.invalidateQueries({ queryKey: ['volunteer-dashboard'] });
      setDeclineTargetId(null);
      setDeclineReason('');
      setProgressNote('');
      const extra =
        vars.action === 'decline' && res.data.reassignedTo
          ? ` Auto-reassigned to ${res.data.reassignedTo.volunteerName}.`
          : '';
      addToast({
        title: `Assignment ${vars.action}ed`,
        message: `Workflow updated.${extra}`,
        variant: 'success',
      });
    },
    onError: (err) => {
      addToast({ title: 'Action Failed', message: err.message, variant: 'error' });
    },
  });

  const claimMutation = useMutation({
    mutationFn: (requestId) => api.post(`/volunteers/requests/${requestId}/claim`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['volunteer-dashboard'] });
      addToast({
        title: 'Request Claimed',
        message: 'Assignment added to your active dispatch queue.',
        variant: 'success',
      });
    },
    onError: (err) => {
      addToast({ title: 'Could not claim request', message: err.message, variant: 'error' });
    },
  });

  const profile = data?.profile;
  const activeAssignments = data?.activeAssignments || [];
  const nearbyRequests = data?.nearbyRequests || [];
  const history = data?.history || [];

  const isAvailable = profile?.availabilityStatus === 'available';
  const hasActive = activeAssignments.length > 0;

  return (
    <DashboardLayout
      title={`Responder Console — ${user?.name}`}
      subtitle="Available → Assigned → Accepted → In Progress → Completed"
      actionSlot={
        profile && (
          <button
            type="button"
            disabled={toggleAvailability.isPending || hasActive}
            onClick={() => toggleAvailability.mutate(isAvailable ? 'offline' : 'available')}
            className={isAvailable ? 'btn-primary' : 'btn-secondary'}
            title={hasActive ? 'Complete or decline your active assignment first' : 'Toggle availability'}
          >
            <Power className="h-4 w-4" />
            {hasActive
              ? `Active (${profile.availabilityStatus})`
              : isAvailable
              ? 'Available for Dispatch'
              : 'Offline — Go Available'}
          </button>
        )
      }
    >
      {isLoading ? (
        <div className="space-y-4">
          <CardSkeleton rows={4} />
          <CardSkeleton rows={4} />
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-4">
            <div className="panel p-4">
              <p className="text-xs text-glacier-500">Dispatch Status</p>
              <p className="mt-1 text-lg font-semibold capitalize text-navy-900">
                {profile?.availabilityStatus}
              </p>
            </div>
            <div className="panel p-4">
              <p className="text-xs text-glacier-500">Vehicle & Radius</p>
              <p className="mt-1 text-lg font-semibold capitalize text-navy-900">
                {profile?.vehicleType?.replace('_', ' ')} • {profile?.maxDistanceKm} km
              </p>
            </div>
            <div className="panel p-4">
              <p className="text-xs text-glacier-500">Completed Assists</p>
              <p className="mt-1 font-mono text-lg font-bold text-emerald-700">
                {profile?.completedCount || 0}
              </p>
            </div>
            <div className="panel p-4">
              <p className="text-xs text-glacier-500">Assigned Region</p>
              <p className="mt-1 text-lg font-semibold text-navy-900">{profile?.region}</p>
            </div>
          </div>

          <section className="space-y-3">
            <h2 className="text-sm font-semibold text-navy-900">
              Active Assignment ({activeAssignments.length})
            </h2>
            {activeAssignments.length === 0 ? (
              <EmptyState
                icon={Truck}
                title="No active dispatch assignment"
                description={
                  isAvailable
                    ? 'You are marked available. Claim a nearby request below or wait for coordinator dispatch.'
                    : 'Toggle your availability above to receive nearby winter emergency assignments.'
                }
              />
            ) : (
              activeAssignments.map((a) => {
                const req = a.requestId;
                const center = a.centerId || req?.assignedCenterId || req?.recommendedCenterId;
                const reqCoords = req?.location?.coordinates;
                const navUrl = reqCoords
                  ? `https://www.openstreetmap.org/directions?to=${reqCoords[1]}%2C${reqCoords[0]}`
                  : '#';

                return (
                  <div key={a._id} className="panel border-arctic-500/40 p-6 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-4 border-b border-glacier-100 pb-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            to={`/requests/${req?._id}`}
                            className="font-mono text-sm font-bold text-arctic-700 hover:underline"
                          >
                            {req?.referenceCode}
                          </Link>
                          <UrgencyBadge urgency={req?.urgency} />
                          <RequestStatusBadge status={req?.status} />
                        </div>
                        <h3 className="mt-1 text-base font-semibold text-navy-900">
                          {CATEGORY_LABELS[req?.category]} — {req?.peopleCount} person(s)
                        </h3>
                        <p className="text-xs text-glacier-600">{req?.location?.address}</p>
                      </div>

                      <a
                        href={navUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="btn-secondary text-xs"
                      >
                        <Navigation className="h-3.5 w-3.5 text-arctic-600" />
                        Navigate to Location
                      </a>
                    </div>

                    <div className="grid gap-4 md:grid-cols-2 text-xs">
                      <div className="rounded-lg bg-glacier-50 p-3.5 space-y-1">
                        <p className="font-semibold text-navy-900">Citizen Request Details</p>
                        <p className="text-glacier-700">{req?.description}</p>
                        <p className="pt-1 font-medium text-navy-900">
                          Contact: {req?.contactName} • {req?.contactPhone}
                        </p>
                      </div>

                      <div className="rounded-lg bg-arctic-50/60 p-3.5 space-y-1">
                        <p className="font-semibold text-navy-900">Destination / Supply Hub</p>
                        {center ? (
                          <>
                            <Link
                              to={`/resources/${center._id}`}
                              className="font-medium text-arctic-700 hover:underline"
                            >
                              {center.name}
                            </Link>
                            <p className="text-glacier-700">{center.address}</p>
                            <p className="text-glacier-600">Desk: {center.contactPhone}</p>
                          </>
                        ) : (
                          <p className="text-glacier-600">Direct field assistance</p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 pt-2">
                      {a.status === 'pending' && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              assignmentMutation.mutate({ assignmentId: a._id, action: 'accept' })
                            }
                            className="btn-primary text-xs"
                          >
                            <CheckCircle2 className="h-4 w-4" />
                            Accept Assignment
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeclineTargetId(a._id)}
                            className="btn-secondary text-xs text-rose-700 hover:bg-rose-50"
                          >
                            <XCircle className="h-4 w-4" />
                            Decline (Auto-Reassign)
                          </button>
                        </>
                      )}

                      {a.status === 'accepted' && (
                        <button
                          type="button"
                          onClick={() =>
                            assignmentMutation.mutate({
                              assignmentId: a._id,
                              action: 'start',
                              body: { notes: progressNote || 'En route to assist citizen.' },
                            })
                          }
                          className="btn-primary text-xs"
                        >
                          <PlayCircle className="h-4 w-4" />
                          Start Assistance (In Progress)
                        </button>
                      )}

                      {['accepted', 'in_progress'].includes(a.status) && (
                        <div className="flex flex-1 flex-wrap items-center gap-2">
                          <input
                            type="text"
                            value={progressNote}
                            onChange={(e) => setProgressNote(e.target.value)}
                            placeholder="Resolution note (e.g., Delivered 2 blankets & arrived at hub)..."
                            className="input-field max-w-sm py-2 text-xs"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              assignmentMutation.mutate({
                                assignmentId: a._id,
                                action: 'complete',
                                body: { notes: progressNote },
                              })
                            }
                            className="btn-urgent text-xs"
                          >
                            <ShieldCheck className="h-4 w-4" />
                            Mark Assistance Completed
                          </button>
                        </div>
                      )}
                    </div>

                    {declineTargetId === a._id && (
                      <div className="rounded-lg border border-rose-200 bg-rose-50 p-3.5 space-y-2.5">
                        <p className="text-xs font-semibold text-rose-900">
                          Reason for declining (Frostline will immediately search for the next closest volunteer)
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <input
                            type="text"
                            value={declineReason}
                            onChange={(e) => setDeclineReason(e.target.value)}
                            placeholder="e.g., Road closed or vehicle unavailable"
                            className="input-field max-w-md py-1.5 text-xs"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              assignmentMutation.mutate({
                                assignmentId: a._id,
                                action: 'decline',
                                body: { reason: declineReason },
                              })
                            }
                            className="btn-urgent py-1.5 text-xs"
                          >
                            Confirm Decline & Reassign
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeclineTargetId(null)}
                            className="btn-secondary py-1.5 text-xs"
                          >
                            Keep Assignment
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </section>

          <div className="grid gap-6 lg:grid-cols-12">
            <div className="lg:col-span-6 space-y-3">
              <h2 className="text-sm font-semibold text-navy-900">
                Nearby Unassigned Requests ({nearbyRequests.length})
              </h2>
              <div className="max-h-[380px] space-y-2.5 overflow-y-auto pr-1">
                {nearbyRequests.length === 0 ? (
                  <div className="panel p-6 text-center text-xs text-glacier-500">
                    All nearby requests currently have responders assigned.
                  </div>
                ) : (
                  nearbyRequests.map((r) => (
                    <div key={r._id} className="panel p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <Link
                              to={`/requests/${r._id}`}
                              className="font-mono text-xs font-bold text-arctic-700 hover:underline"
                            >
                              {r.referenceCode}
                            </Link>
                            <UrgencyBadge urgency={r.urgency} />
                          </div>
                          <p className="mt-1 text-sm font-semibold text-navy-900">
                            {CATEGORY_LABELS[r.category]} ({r.peopleCount} people)
                          </p>
                          <p className="text-xs text-glacier-500">
                            {r.location?.address} • {r.distanceKm} km away
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={!isAvailable || hasActive || claimMutation.isPending}
                          onClick={() => claimMutation.mutate(r._id)}
                          className="btn-primary py-1.5 px-3 text-xs"
                        >
                          Claim
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="lg:col-span-6 space-y-3">
              <h2 className="text-sm font-semibold text-navy-900">Dispatch Area Map</h2>
              <FrostlineMap
                height="380px"
                requests={[
                  ...activeAssignments.map((a) => a.requestId).filter(Boolean),
                  ...nearbyRequests,
                ]}
                volunteers={profile ? [profile] : []}
              />
            </div>
          </div>

          <div className="panel overflow-hidden">
            <div className="border-b border-glacier-100 px-5 py-3.5">
              <h2 className="text-sm font-semibold text-navy-900">Volunteer Activity History</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-glacier-50 text-[11px] uppercase tracking-wider text-glacier-500">
                  <tr>
                    <th className="px-5 py-3">Request</th>
                    <th className="px-5 py-3">Category</th>
                    <th className="px-5 py-3">Outcome</th>
                    <th className="px-5 py-3">Center</th>
                    <th className="px-5 py-3">Updated</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-glacier-100">
                  {history.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-5 py-6 text-center text-glacier-500">
                        No past dispatches recorded yet.
                      </td>
                    </tr>
                  ) : (
                    history.map((h) => (
                      <tr key={h._id}>
                        <td className="px-5 py-3 font-mono font-semibold text-navy-900">
                          {h.requestId?.referenceCode || '—'}
                        </td>
                        <td className="px-5 py-3">{CATEGORY_LABELS[h.requestId?.category] || '—'}</td>
                        <td className="px-5 py-3 capitalize font-medium">{h.status}</td>
                        <td className="px-5 py-3">{h.centerId?.name || 'Direct Field'}</td>
                        <td className="px-5 py-3 text-glacier-500">{formatRelativeTime(h.updatedAt)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
