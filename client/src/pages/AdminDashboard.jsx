import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Users,
  Building2,
  Activity,
  X,
  ArrowUpDown,
} from 'lucide-react';
import { api } from '../services/api';
import { useToast } from '../context/ToastContext';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { FrostlineMap } from '../components/map/FrostlineMap';
import {
  UrgencyBadge,
  RequestStatusBadge,
  OperatingStatusBadge,
  VerificationBadge,
} from '../components/ui/StatusBadge';
import { KpiGridSkeleton } from '../components/ui/Skeletons';
import { CATEGORY_LABELS, formatRelativeTime, getEffectiveVerification } from '../utils/formatters';

export default function AdminDashboard() {
  const { addToast } = useToast();
  const queryClient = useQueryClient();

  const [filters, setFilters] = useState({
    status: 'all',
    urgency: 'all',
    category: 'all',
    region: 'all',
    search: '',
    sortBy: 'createdAt',
    order: 'desc',
    page: 1,
  });

  const [selectedMapItem, setSelectedMapItem] = useState(null);
  const [inspectRequest, setInspectRequest] = useState(null);
  const [assignForm, setAssignForm] = useState({ centerId: '', volunteerId: '', notes: '' });
  const [resolutionNotes, setResolutionNotes] = useState('');

  const { data: overview, isLoading: loadingOverview } = useQuery({
    queryKey: ['admin-overview'],
    queryFn: async () => (await api.get('/admin/overview')).data,
  });

  const { data: requestsRes, isLoading: loadingRequests } = useQuery({
    queryKey: ['requests', 'admin', filters],
    queryFn: async () => {
      const params = new URLSearchParams({
        status: filters.status,
        urgency: filters.urgency,
        category: filters.category,
        region: filters.region,
        search: filters.search,
        sortBy: filters.sortBy,
        order: filters.order,
        page: String(filters.page),
        limit: '10',
      });
      return (await api.get(`/requests?${params.toString()}`)).data;
    },
  });

  const escalationSweepMutation = useMutation({
    mutationFn: () => api.post('/admin/escalate-sweep'),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
      queryClient.invalidateQueries({ queryKey: ['requests'] });
      addToast({
        title: 'SLA Escalation Check Complete',
        message: `${res.data.escalatedCount} critical request(s) escalated.`,
        variant: res.data.escalatedCount > 0 ? 'urgent' : 'info',
      });
    },
  });

  const rematchMutation = useMutation({
    mutationFn: (requestId) => api.post(`/requests/${requestId}/match`),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['requests'] });
      setInspectRequest(res.data.request);
      addToast({
        title: 'Matching Engine Re-Evaluated',
        message: res.data.matching?.recommended
          ? `Top match: ${res.data.matching.recommended.centerName} (${res.data.matching.recommended.matchScore}/100)`
          : 'No eligible center matched.',
        variant: 'success',
      });
    },
  });

  const assignMutation = useMutation({
    mutationFn: ({ requestId, payload }) => api.post(`/requests/${requestId}/assign`, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['requests'] });
      queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
      setInspectRequest(null);
      addToast({
        title: 'Resources & Volunteer Assigned',
        message: 'Atomic capacity lock confirmed and live notifications sent.',
        variant: 'success',
      });
    },
    onError: (err) => addToast({ title: 'Assignment Conflict', message: err.message, variant: 'error' }),
  });

  const statusMutation = useMutation({
    mutationFn: ({ requestId, status, notes }) =>
      api.patch(`/requests/${requestId}/status`, { status, notes }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['requests'] });
      queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
      setInspectRequest(null);
      setResolutionNotes('');
      addToast({ title: 'Request Status Updated', variant: 'success' });
    },
    onError: (err) => addToast({ title: 'Update Failed', message: err.message, variant: 'error' }),
  });

  const verifyCenterMutation = useMutation({
    mutationFn: ({ centerId, verificationStatus, isApprovedByAdmin }) =>
      api.patch(`/resources/${centerId}/verify`, { verificationStatus, isApprovedByAdmin }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
      queryClient.invalidateQueries({ queryKey: ['resources'] });
      addToast({ title: 'Center Verification Updated', variant: 'success' });
    },
  });

  const metrics = overview?.metrics || {};
  const centers = overview?.centers || [];
  const volunteers = overview?.volunteers || [];
  const availableVolunteers = volunteers.filter(
    (v) => v.availabilityStatus === 'available' && !v.activeAssignmentId
  );
  const requestRows = requestsRes?.data || [];
  const pagination = requestsRes?.pagination || { page: 1, totalPages: 1, total: 0 };

  const openInspect = (reqRow) => {
    setInspectRequest(reqRow);
    setAssignForm({
      centerId:
        reqRow.assignedCenterId?._id ||
        reqRow.recommendedCenterId?._id ||
        '',
      volunteerId: reqRow.assignedVolunteerId?._id || '',
      notes: '',
    });
    setResolutionNotes('');
  };

  const toggleSort = (field) => {
    setFilters((f) => ({
      ...f,
      sortBy: field,
      order: f.sortBy === field && f.order === 'desc' ? 'asc' : 'desc',
      page: 1,
    }));
  };

  const kpiCards = [
    { label: 'Total Active Requests', value: metrics.totalActiveRequests ?? 0, tone: 'text-navy-900' },
    { label: 'Critical Requests', value: metrics.criticalRequests ?? 0, tone: 'text-urgent-600' },
    { label: 'Pending Assignments', value: metrics.pendingAssignments ?? 0, tone: 'text-amber-700' },
    { label: 'Resolved Requests', value: metrics.resolvedRequests ?? 0, tone: 'text-emerald-700' },
    { label: 'Available Centres', value: metrics.availableWarmingCenters ?? 0, tone: 'text-arctic-700' },
    { label: 'Available Volunteers', value: metrics.availableVolunteers ?? 0, tone: 'text-arctic-700' },
    { label: 'Low Stock Alerts', value: metrics.lowStockResources ?? 0, tone: 'text-rose-700' },
    { label: 'Unresolved Queue', value: metrics.unresolvedRequests ?? 0, tone: 'text-navy-900' },
  ];

  return (
    <DashboardLayout
      title="Emergency Operations Centre (EOC)"
      subtitle="Real-time winter coordination, weighted resource matching, volunteer dispatch, and audit governance."
      actionSlot={
        <button
          type="button"
          onClick={() => escalationSweepMutation.mutate()}
          disabled={escalationSweepMutation.isPending}
          className="btn-urgent text-xs"
        >
          <AlertTriangle className="h-3.5 w-3.5" />
          Run Critical Escalation Check
        </button>
      }
    >
      <div className="space-y-6">
        {loadingOverview ? (
          <KpiGridSkeleton count={8} />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {kpiCards.map((k) => (
              <div key={k.label} className="panel px-4 py-3.5">
                <p className="text-[11px] font-medium uppercase tracking-wider text-glacier-500">
                  {k.label}
                </p>
                <p className={`mt-1.5 font-mono text-2xl font-bold ${k.tone}`}>{k.value}</p>
              </div>
            ))}
          </div>
        )}

        <div className="panel p-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-glacier-500" />
              <input
                type="text"
                value={filters.search}
                onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value, page: 1 }))}
                placeholder="Search ref code, address, city, description..."
                className="input-field pl-9 py-2 text-xs"
              />
            </div>

            <div className="flex items-center gap-1.5 text-xs text-glacier-500">
              <SlidersHorizontal className="h-3.5 w-3.5" />
            </div>

            <select
              value={filters.urgency}
              onChange={(e) => setFilters((f) => ({ ...f, urgency: e.target.value, page: 1 }))}
              className="input-field w-32 py-2 text-xs"
            >
              <option value="all">All Urgency</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>

            <select
              value={filters.status}
              onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value, page: 1 }))}
              className="input-field w-36 py-2 text-xs"
            >
              <option value="all">All Statuses</option>
              <option value="submitted">Submitted</option>
              <option value="matched">Matched</option>
              <option value="assigned">Assigned</option>
              <option value="accepted">Accepted</option>
              <option value="in_progress">In Progress</option>
              <option value="escalated">Escalated</option>
              <option value="resolved">Resolved</option>
            </select>

            <select
              value={filters.category}
              onChange={(e) => setFilters((f) => ({ ...f, category: e.target.value, page: 1 }))}
              className="input-field w-40 py-2 text-xs"
            >
              <option value="all">All Categories</option>
              {Object.entries(CATEGORY_LABELS).map(([k, lbl]) => (
                <option key={k} value={k}>
                  {lbl}
                </option>
              ))}
            </select>

            <select
              value={filters.region}
              onChange={(e) => setFilters((f) => ({ ...f, region: e.target.value, page: 1 }))}
              className="input-field w-36 py-2 text-xs"
            >
              <option value="all">All Regions</option>
              <option value="Metro Core">Metro Core</option>
              <option value="Metro North">Metro North</option>
              <option value="Metro South">Metro South</option>
              <option value="East Metro">East Metro</option>
            </select>
          </div>
        </div>

        <div className="grid gap-5 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <FrostlineMap
              height="430px"
              centers={centers}
              requests={requestRows}
              volunteers={volunteers}
              onSelectItem={setSelectedMapItem}
            />
          </div>

          <div className="panel flex flex-col justify-between p-5 lg:col-span-4">
            <div>
              <h2 className="text-sm font-semibold text-navy-900">Tactical Marker Inspector</h2>
              <p className="text-xs text-glacier-500">
                Click any request, warming centre, or responder pin on the map.
              </p>

              {!selectedMapItem ? (
                <div className="mt-8 rounded-xl border border-dashed border-glacier-200 p-6 text-center text-xs text-glacier-500">
                  Select a map marker to inspect live details, verification state, or trigger dispatch.
                </div>
              ) : selectedMapItem.type === 'request' ? (
                <div className="mt-4 space-y-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-navy-900">
                      {selectedMapItem.data.referenceCode}
                    </span>
                    <UrgencyBadge urgency={selectedMapItem.data.urgency} />
                  </div>
                  <p className="font-semibold text-navy-900">
                    {CATEGORY_LABELS[selectedMapItem.data.category]} ({selectedMapItem.data.peopleCount} people)
                  </p>
                  <p className="text-glacier-700">{selectedMapItem.data.location?.address}</p>
                  <p className="text-glacier-600">{selectedMapItem.data.description}</p>
                  <button
                    type="button"
                    onClick={() => openInspect(selectedMapItem.data)}
                    className="btn-primary w-full text-xs"
                  >
                    Coordinate / Assign Request
                  </button>
                </div>
              ) : selectedMapItem.type === 'center' ? (
                <div className="mt-4 space-y-3 text-xs">
                  <p className="text-sm font-semibold text-navy-900">{selectedMapItem.data.name}</p>
                  <div className="flex flex-wrap gap-1.5">
                    <OperatingStatusBadge status={selectedMapItem.data.operatingStatus} />
                    <VerificationBadge
                      status={getEffectiveVerification(selectedMapItem.data)}
                      isSimulated={selectedMapItem.data.isSimulated}
                    />
                  </div>
                  <p className="text-glacier-600">{selectedMapItem.data.address}</p>
                  {selectedMapItem.data.inventory && (
                    <div className="grid grid-cols-2 gap-2 rounded-lg bg-glacier-50 p-3">
                      <span>Beds: <strong>{selectedMapItem.data.inventory.bedsAvailable}</strong></span>
                      <span>Blankets: <strong>{selectedMapItem.data.inventory.blanketsAvailable}</strong></span>
                      <span>Clothing: <strong>{selectedMapItem.data.inventory.clothingAvailable}</strong></span>
                      <span>Meals: <strong>{selectedMapItem.data.inventory.foodPacksAvailable}</strong></span>
                    </div>
                  )}
                </div>
              ) : (
                <div className="mt-4 space-y-2 text-xs">
                  <p className="text-sm font-semibold text-navy-900">
                    {selectedMapItem.data.userId?.name || 'Responder'}
                  </p>
                  <p className="capitalize">Status: {selectedMapItem.data.availabilityStatus}</p>
                  <p className="text-glacier-600">
                    Completed: {selectedMapItem.data.completedCount} • {selectedMapItem.data.region}
                  </p>
                </div>
              )}
            </div>

            {overview?.lowStockCenters?.length > 0 && (
              <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs">
                <p className="font-semibold text-rose-900">
                  Low Stock Alerts ({overview.lowStockCenters.length})
                </p>
                <p className="mt-1 text-rose-700">
                  {overview.lowStockCenters.map((l) => l.centerId?.name).join(', ')}
                </p>
              </div>
            )}
          </div>
        </div>

        <div className="panel overflow-hidden">
          <div className="flex items-center justify-between border-b border-glacier-100 px-5 py-3.5">
            <h2 className="text-sm font-semibold text-navy-900">
              Emergency Request Operations Queue ({pagination.total})
            </h2>
            <span className="text-xs text-glacier-500">
              Page {pagination.page} of {pagination.totalPages}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-glacier-50 text-[11px] uppercase tracking-wider text-glacier-500">
                <tr>
                  <th className="px-4 py-3">Ref</th>
                  <th className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort('urgency')}
                      className="inline-flex items-center gap-1 hover:text-navy-900"
                    >
                      Urgency <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3">Category / People</th>
                  <th className="px-4 py-3">Location</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Match / Assigned</th>
                  <th className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort('createdAt')}
                      className="inline-flex items-center gap-1 hover:text-navy-900"
                    >
                      Age <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-glacier-100">
                {loadingRequests ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-glacier-500">
                      Loading requests...
                    </td>
                  </tr>
                ) : requestRows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-glacier-500">
                      No emergency requests match the active filters.
                    </td>
                  </tr>
                ) : (
                  requestRows.map((r) => (
                    <tr key={r._id} className="hover:bg-glacier-50/70">
                      <td className="px-4 py-3 font-mono font-semibold text-navy-900">
                        <Link to={`/requests/${r._id}`} className="text-arctic-700 hover:underline">
                          {r.referenceCode}
                        </Link>
                      </td>
                      <td className="px-4 py-3">
                        <UrgencyBadge urgency={r.urgency} />
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-medium text-navy-900">{CATEGORY_LABELS[r.category]}</span>
                        <span className="block text-[11px] text-glacier-500">{r.peopleCount} person(s)</span>
                      </td>
                      <td className="px-4 py-3 max-w-[200px] truncate">
                        <span className="text-navy-900">{r.location?.address}</span>
                        <span className="block text-[11px] text-glacier-500">{r.location?.region}</span>
                      </td>
                      <td className="px-4 py-3">
                        <RequestStatusBadge status={r.status} />
                      </td>
                      <td className="px-4 py-3">
                        <span className="block font-medium text-navy-900">
                          {(r.assignedCenterId || r.recommendedCenterId)?.name || 'Unmatched'}
                        </span>
                        <span className="text-[11px] text-glacier-500">
                          {r.assignedVolunteerId?.userId?.name
                            ? `Vol: ${r.assignedVolunteerId.userId.name}`
                            : r.matchScore
                            ? `Match Score: ${r.matchScore}/100`
                            : 'No volunteer yet'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-glacier-500">
                        {formatRelativeTime(r.createdAt)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => openInspect(r)}
                          className="btn-secondary py-1 px-2.5 text-xs"
                        >
                          Coordinate
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between border-t border-glacier-100 px-5 py-3 text-xs">
            <button
              type="button"
              disabled={!pagination.hasPrev}
              onClick={() => setFilters((f) => ({ ...f, page: f.page - 1 }))}
              className="btn-secondary py-1.5 px-3 text-xs"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={!pagination.hasNext}
              onClick={() => setFilters((f) => ({ ...f, page: f.page + 1 }))}
              className="btn-secondary py-1.5 px-3 text-xs"
            >
              Next
            </button>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          <div className="panel p-5 space-y-3 lg:col-span-6">
            <div className="flex items-center gap-2">
              <Building2 className="h-4 w-4 text-arctic-700" />
              <h2 className="text-sm font-semibold text-navy-900">
                Resource Centre Verification & Approvals
              </h2>
            </div>
            <div className="space-y-2.5 max-h-[320px] overflow-y-auto pr-1">
              {centers.map((c) => (
                <div
                  key={c._id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-glacier-200 p-3 text-xs"
                >
                  <div>
                    <p className="font-semibold text-navy-900">{c.name}</p>
                    <p className="text-glacier-500">
                      {c.city} • Beds: {c.inventory?.bedsAvailable ?? 0} • Updated{' '}
                      {formatRelativeTime(c.lastUpdatedAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <VerificationBadge status={getEffectiveVerification(c)} isSimulated={c.isSimulated} />
                    {(!c.isApprovedByAdmin || c.verificationStatus !== 'verified') && (
                      <button
                        type="button"
                        onClick={() =>
                          verifyCenterMutation.mutate({
                            centerId: c._id,
                            verificationStatus: 'verified',
                            isApprovedByAdmin: true,
                          })
                        }
                        className="btn-primary py-1 px-2.5 text-[11px]"
                      >
                        <ShieldCheck className="h-3 w-3" /> Verify & Approve
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="panel p-5 space-y-3 lg:col-span-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-arctic-700" />
                <h2 className="text-sm font-semibold text-navy-900">Audit & Activity Trail</h2>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-glacier-500">
                <Users className="h-3.5 w-3.5" /> {availableVolunteers.length}/{volunteers.length} vol. ready
              </div>
            </div>
            <div className="space-y-2 max-h-[320px] overflow-y-auto pr-1 text-xs">
              {(overview?.recentLogs || []).map((log) => (
                <div key={log._id} className="rounded-lg bg-glacier-50 px-3 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-semibold text-arctic-700">
                      {log.action}
                    </span>
                    <span className="text-[11px] text-glacier-500">
                      {formatRelativeTime(log.createdAt)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-glacier-800">{log.summary}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {inspectRequest && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/60 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-glacier-200 bg-white p-6 shadow-elevated space-y-5">
            <div className="flex items-start justify-between gap-3 border-b border-glacier-100 pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <Link
                    to={`/requests/${inspectRequest._id}`}
                    className="font-mono text-base font-bold text-arctic-700 hover:underline"
                  >
                    {inspectRequest.referenceCode}
                  </Link>
                  <UrgencyBadge urgency={inspectRequest.urgency} />
                  <RequestStatusBadge status={inspectRequest.status} />
                </div>
                <p className="mt-1 text-xs text-glacier-600">
                  {CATEGORY_LABELS[inspectRequest.category]} • {inspectRequest.peopleCount} person(s) •{' '}
                  {inspectRequest.location?.address}
                </p>
                <p className="mt-0.5 text-xs text-glacier-500">
                  Contact: <strong className="text-navy-900">{inspectRequest.contactName}</strong> • {inspectRequest.contactPhone}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectRequest(null)}
                className="rounded-lg p-1.5 text-glacier-500 hover:bg-glacier-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-xl border border-arctic-200 bg-arctic-50/50 p-4 text-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-semibold text-arctic-700">
                  <Cpu className="h-4 w-4" /> Intelligent Matching Analysis
                </span>
                <button
                  type="button"
                  onClick={() => rematchMutation.mutate(inspectRequest._id)}
                  className="font-semibold text-arctic-700 hover:underline"
                >
                  Re-Evaluate Match
                </button>
              </div>
              <p className="text-navy-900">
                {inspectRequest.matchExplanation || 'Click Re-Evaluate Match to score candidates.'}
              </p>
              {(inspectRequest.assignedCenterId || inspectRequest.recommendedCenterId) && (() => {
                const matched = inspectRequest.assignedCenterId || inspectRequest.recommendedCenterId;
                const matchedVerif = getEffectiveVerification(matched);
                return (
                  <div className="flex flex-wrap items-center gap-2">
                    <VerificationBadge status={matchedVerif} isSimulated={matched.isSimulated} />
                    {matchedVerif !== 'verified' && (
                      <span className="text-[11px] font-medium text-amber-800">
                        Live inventory unconfirmed ({matchedVerif === 'outdated' ? 'update >12h old' : 'unverified listing'}).
                      </span>
                    )}
                  </div>
                );
              })()}
              {inspectRequest.matchBreakdown && (
                <div className="grid grid-cols-3 gap-2 pt-1 font-mono text-[11px] text-glacier-700 sm:grid-cols-6">
                  <div>Cap: {inspectRequest.matchBreakdown.capacity}/32</div>
                  <div>Dist: {inspectRequest.matchBreakdown.distance}/24</div>
                  <div>Verif: {inspectRequest.matchBreakdown.verification}/16</div>
                  <div>Suit: {inspectRequest.matchBreakdown.suitability}/14</div>
                  <div>Fresh: {inspectRequest.matchBreakdown.freshness}/8</div>
                  <div>Vol: {inspectRequest.matchBreakdown.volunteerCoverage}/6</div>
                </div>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-navy-900">
                  Assign / Reassign Resource Center
                </label>
                <select
                  value={assignForm.centerId}
                  onChange={(e) => setAssignForm((f) => ({ ...f, centerId: e.target.value }))}
                  className="input-field text-xs"
                >
                  <option value="">-- Select Center --</option>
                  {centers.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.name} ({c.operatingStatus}, {c.inventory?.bedsAvailable ?? 0} beds)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-navy-900">
                  Assign / Reassign Available Volunteer
                </label>
                <select
                  value={assignForm.volunteerId}
                  onChange={(e) => setAssignForm((f) => ({ ...f, volunteerId: e.target.value }))}
                  className="input-field text-xs"
                >
                  <option value="">-- Select Available Volunteer --</option>
                  {inspectRequest.assignedVolunteerId &&
                    !availableVolunteers.some(
                      (v) => v._id === inspectRequest.assignedVolunteerId._id
                    ) && (
                      <option value={inspectRequest.assignedVolunteerId._id}>
                        {inspectRequest.assignedVolunteerId.userId?.name || 'Current Volunteer'} (Currently Assigned)
                      </option>
                    )}
                  {availableVolunteers.map((v) => (
                    <option key={v._id} value={v._id}>
                      {v.userId?.name} ({v.region} • {v.vehicleType})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                disabled={assignMutation.isPending || (!assignForm.centerId && !assignForm.volunteerId)}
                onClick={() =>
                  assignMutation.mutate({
                    requestId: inspectRequest._id,
                    payload: {
                      ...(assignForm.centerId ? { centerId: assignForm.centerId } : {}),
                      ...(assignForm.volunteerId ? { volunteerId: assignForm.volunteerId } : {}),
                      notes: assignForm.notes,
                    },
                  })
                }
                className="btn-primary text-xs"
              >
                Confirm Atomic Assignment
              </button>

              {inspectRequest.status !== 'escalated' && inspectRequest.status !== 'resolved' && (
                <button
                  type="button"
                  onClick={() =>
                    statusMutation.mutate({
                      requestId: inspectRequest._id,
                      status: 'escalated',
                      notes: 'Escalated by coordinator.',
                    })
                  }
                  className="btn-urgent text-xs"
                >
                  Escalate Critical
                </button>
              )}
            </div>

            {inspectRequest.status !== 'resolved' && (
              <div className="border-t border-glacier-100 pt-4 space-y-2">
                <label className="block text-xs font-semibold text-navy-900">
                  Operational Resolution Confirmation
                </label>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={resolutionNotes}
                    onChange={(e) => setResolutionNotes(e.target.value)}
                    placeholder="Confirmation note before marking resolved..."
                    className="input-field flex-1 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      statusMutation.mutate({
                        requestId: inspectRequest._id,
                        status: 'resolved',
                        notes: resolutionNotes || 'Confirmed resolved by Emergency Coordinator.',
                      })
                    }
                    className="btn-secondary text-xs text-emerald-700"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Mark Resolved
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
