import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Building2,
  Plus,
  Save,
  CheckCircle2,
  XCircle,
  Clock,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { FrostlineMap } from '../components/map/FrostlineMap';
import {
  OperatingStatusBadge,
  VerificationBadge,
  UrgencyBadge,
  RequestStatusBadge,
} from '../components/ui/StatusBadge';
import { EmptyState } from '../components/ui/EmptyState';
import { CardSkeleton } from '../components/ui/Skeletons';
import { CATEGORY_LABELS, formatRelativeTime } from '../utils/formatters';

const centerSchema = z.object({
  name: z.string().min(3),
  centerType: z.enum(['warming_center', 'overnight_shelter', 'supply_hub', 'medical_post', 'community_hall']),
  address: z.string().min(4),
  city: z.string().min(2),
  region: z.string().min(2),
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  contactPhone: z.string().min(7),
  operatingHours: z.string().min(3),
  bedsTotal: z.coerce.number().int().min(0),
  bedsAvailable: z.coerce.number().int().min(0),
  blanketsAvailable: z.coerce.number().int().min(0),
  clothingAvailable: z.coerce.number().int().min(0),
  foodPacksAvailable: z.coerce.number().int().min(0),
});

export default function ProviderDashboard() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const queryClient = useQueryClient();

  const [selectedCenterId, setSelectedCenterId] = useState(null);
  const [showRegisterForm, setShowRegisterForm] = useState(false);
  const [stockDraft, setStockDraft] = useState({});

  const { data: centersRes, isLoading } = useQuery({
    queryKey: ['resources', 'mine'],
    queryFn: async () => (await api.get('/resources?mine=true')).data,
  });

  const centers = centersRes?.data || [];
  const activeCenter = centers.find((c) => c._id === selectedCenterId) || centers[0] || null;

  useEffect(() => {
    if (activeCenter && activeCenter.inventory) {
      setStockDraft({
        operatingStatus: activeCenter.operatingStatus,
        bedsTotal: activeCenter.inventory.bedsTotal,
        bedsAvailable: activeCenter.inventory.bedsAvailable,
        blanketsAvailable: activeCenter.inventory.blanketsAvailable,
        clothingAvailable: activeCenter.inventory.clothingAvailable,
        foodPacksAvailable: activeCenter.inventory.foodPacksAvailable,
        waterUnitsAvailable: activeCenter.inventory.waterUnitsAvailable,
        heatingUnitsAvailable: activeCenter.inventory.heatingUnitsAvailable,
        medicalKitsAvailable: activeCenter.inventory.medicalKitsAvailable,
      });
    }
  }, [activeCenter]);

  const { data: incomingRes } = useQuery({
    queryKey: ['center-requests', activeCenter?._id],
    enabled: Boolean(activeCenter?._id),
    queryFn: async () => (await api.get(`/resources/${activeCenter._id}/requests`)).data,
  });

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(centerSchema),
    defaultValues: {
      centerType: 'warming_center',
      city: user?.city || 'Minneapolis',
      region: user?.region || 'Metro Core',
      lat: 44.978,
      lng: -93.265,
      operatingHours: '24/7 Emergency Operations',
      bedsTotal: 25,
      bedsAvailable: 25,
      blanketsAvailable: 50,
      clothingAvailable: 30,
      foodPacksAvailable: 60,
    },
  });

  const createCenterMutation = useMutation({
    mutationFn: (vals) =>
      api.post('/resources', {
        name: vals.name,
        centerType: vals.centerType,
        address: vals.address,
        city: vals.city,
        region: vals.region,
        lat: vals.lat,
        lng: vals.lng,
        contactPhone: vals.contactPhone,
        operatingHours: vals.operatingHours,
        inventory: {
          bedsTotal: vals.bedsTotal,
          bedsAvailable: vals.bedsAvailable,
          blanketsAvailable: vals.blanketsAvailable,
          clothingAvailable: vals.clothingAvailable,
          foodPacksAvailable: vals.foodPacksAvailable,
        },
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['resources'] });
      setSelectedCenterId(res.data.center._id);
      setShowRegisterForm(false);
      reset();
      addToast({
        title: 'Resource Center Registered',
        message: 'Submitted for coordinator verification. You can manage stock immediately.',
        variant: 'success',
      });
    },
    onError: (err) => addToast({ title: 'Registration failed', message: err.message, variant: 'error' }),
  });

  const saveInventoryMutation = useMutation({
    mutationFn: () => api.patch(`/resources/${activeCenter._id}/inventory`, stockDraft),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['resources'] });
      addToast({
        title: 'Inventory & Status Updated',
        message: 'Fresh timestamp published to the Frostline matching engine.',
        variant: 'success',
      });
    },
    onError: (err) => addToast({ title: 'Update failed', message: err.message, variant: 'error' }),
  });

  const decisionMutation = useMutation({
    mutationFn: ({ requestId, decision, reason }) =>
      api.post(`/resources/${activeCenter._id}/requests/${requestId}/decision`, {
        decision,
        reason,
      }),
    onSuccess: (res, vars) => {
      queryClient.invalidateQueries({ queryKey: ['center-requests'] });
      queryClient.invalidateQueries({ queryKey: ['resources'] });
      addToast({
        title: `Allocation ${vars.decision === 'accept' ? 'Confirmed' : 'Rejected'}`,
        message:
          vars.decision === 'reject' && res.data.alternativeRecommended
            ? `Alternative recommended: ${res.data.alternativeRecommended.centerName}.`
            : 'Citizen and EOC notified.',
        variant: 'success',
      });
    },
    onError: (err) => addToast({ title: 'Action failed', message: err.message, variant: 'error' }),
  });

  const watchedLat = watch('lat');
  const watchedLng = watch('lng');

  return (
    <DashboardLayout
      title={`Resource Provider Portal — ${user?.name}`}
      subtitle="Manage shelter capacity, winter stock levels, verification freshness, and incoming allocations."
      actionSlot={
        <button
          type="button"
          onClick={() => setShowRegisterForm((v) => !v)}
          className="btn-primary text-xs"
        >
          <Plus className="h-4 w-4" />
          {showRegisterForm ? 'Close Registration' : 'Register Resource Centre'}
        </button>
      }
    >
      <div className="space-y-6">
        {showRegisterForm && (
          <div className="panel border-arctic-500/40 p-6">
            <h2 className="text-base font-semibold text-navy-900">Register New Warming / Supply Centre</h2>
            <form
              onSubmit={handleSubmit((vals) => createCenterMutation.mutate(vals))}
              className="mt-4 grid gap-5 lg:grid-cols-12"
            >
              <div className="space-y-4 lg:col-span-7">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-navy-900">Centre Name</label>
                    <input {...register('name')} className="input-field" placeholder="e.g., Midtown Warming Refuge" />
                    {errors.name && <p className="mt-1 text-[11px] text-rose-600">{errors.name.message}</p>}
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-navy-900">Facility Type</label>
                    <select {...register('centerType')} className="input-field">
                      <option value="warming_center">Warming Center</option>
                      <option value="overnight_shelter">Overnight Shelter</option>
                      <option value="supply_hub">Supply Hub</option>
                      <option value="medical_post">Medical Post</option>
                      <option value="community_hall">Community Hall</option>
                    </select>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-navy-900">Street Address</label>
                    <input {...register('address')} className="input-field" />
                    {errors.address && <p className="mt-1 text-[11px] text-rose-600">{errors.address.message}</p>}
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-navy-900">City</label>
                    <input {...register('city')} className="input-field" />
                    {errors.city && <p className="mt-1 text-[11px] text-rose-600">{errors.city.message}</p>}
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-navy-900">Region</label>
                    <select {...register('region')} className="input-field">
                      <option value="Metro Core">Metro Core</option>
                      <option value="Metro North">Metro North</option>
                      <option value="Metro South">Metro South</option>
                      <option value="East Metro">East Metro</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-navy-900">Desk Phone</label>
                    <input {...register('contactPhone')} className="input-field" />
                    {errors.contactPhone && <p className="mt-1 text-[11px] text-rose-600">{errors.contactPhone.message}</p>}
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-navy-900">Hours</label>
                    <input {...register('operatingHours')} className="input-field" />
                    {errors.operatingHours && <p className="mt-1 text-[11px] text-rose-600">{errors.operatingHours.message}</p>}
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-5">
                  <div>
                    <label className="mb-1 block text-[11px] font-medium">Total Beds</label>
                    <input type="number" {...register('bedsTotal')} className="input-field" />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium">Open Beds</label>
                    <input type="number" {...register('bedsAvailable')} className="input-field" />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium">Blankets</label>
                    <input type="number" {...register('blanketsAvailable')} className="input-field" />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium">Clothing</label>
                    <input type="number" {...register('clothingAvailable')} className="input-field" />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium">Food Packs</label>
                    <input type="number" {...register('foodPacksAvailable')} className="input-field" />
                  </div>
                </div>
              </div>

              <div className="space-y-3 lg:col-span-5">
                <p className="text-xs font-semibold text-navy-900">Click Map to Set Centre Coordinates</p>
                <FrostlineMap
                  height="230px"
                  pickedLocation={{ lat: Number(watchedLat), lng: Number(watchedLng) }}
                  onPickLocation={({ lat, lng }) => {
                    setValue('lat', lat);
                    setValue('lng', lng);
                  }}
                />
                <button type="submit" disabled={isSubmitting} className="btn-primary w-full">
                  Register Centre
                </button>
              </div>
            </form>
          </div>
        )}

        {isLoading ? (
          <CardSkeleton rows={5} />
        ) : centers.length === 0 ? (
          <EmptyState
            icon={Building2}
            title="No resource centres registered under your account"
            description="Register your warming shelter or relief supply hub to publish verified capacity to Frostline."
            action={
              <button type="button" onClick={() => setShowRegisterForm(true)} className="btn-primary">
                Register Resource Centre
              </button>
            }
          />
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              {centers.map((c) => (
                <button
                  key={c._id}
                  type="button"
                  onClick={() => setSelectedCenterId(c._id)}
                  className={`rounded-lg border px-3.5 py-2 text-xs font-semibold transition ${
                    activeCenter?._id === c._id
                      ? 'border-navy-900 bg-navy-900 text-white'
                      : 'border-glacier-200 bg-white text-navy-900 hover:bg-glacier-100'
                  }`}
                >
                  {c.name}
                </button>
              ))}
            </div>

            {activeCenter && (
              <div className="grid gap-6 lg:grid-cols-12">
                <div className="panel space-y-5 p-6 lg:col-span-7">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-glacier-100 pb-4">
                    <div>
                      <Link
                        to={`/resources/${activeCenter._id}`}
                        className="text-base font-semibold text-navy-900 hover:text-arctic-700 hover:underline"
                      >
                        {activeCenter.name}
                      </Link>
                      <p className="text-xs text-glacier-500">{activeCenter.address}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <OperatingStatusBadge status={activeCenter.operatingStatus} />
                      <VerificationBadge
                        status={activeCenter.effectiveVerification || activeCenter.verificationStatus}
                        isSimulated={activeCenter.isSimulated}
                      />
                    </div>
                  </div>

                  <div className="grid gap-3 rounded-xl border border-glacier-200 bg-glacier-50 p-3.5 text-xs sm:grid-cols-2">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                      <div>
                        <span className="block text-[11px] text-glacier-500">Last Admin Verification</span>
                        <span className="font-semibold text-navy-900">
                          {activeCenter.lastVerifiedAt
                            ? formatRelativeTime(activeCenter.lastVerifiedAt)
                            : 'Unverified — awaiting coordinator check'}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Clock className="h-4 w-4 text-arctic-600 shrink-0" />
                      <div>
                        <span className="block text-[11px] text-glacier-500">Last Stock Update</span>
                        <span className="font-semibold text-navy-900">
                          {formatRelativeTime(activeCenter.lastUpdatedAt)}
                          {activeCenter.isOutdated && (
                            <span className="ml-1.5 text-rose-600">(Outdated &gt;12h)</span>
                          )}
                        </span>
                      </div>
                    </div>
                  </div>

                  {!activeCenter.isApprovedByAdmin && (
                    <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                      <AlertTriangle className="h-4 w-4 shrink-0" />
                      This centre is pending initial coordinator approval before appearing on public matching routes.
                    </div>
                  )}

                  <div className="grid gap-4 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-navy-900">
                        Operating Status
                      </label>
                      <select
                        value={stockDraft.operatingStatus || 'open'}
                        onChange={(e) =>
                          setStockDraft((d) => ({ ...d, operatingStatus: e.target.value }))
                        }
                        className="input-field"
                      >
                        <option value="open">Open</option>
                        <option value="limited">Limited Capacity</option>
                        <option value="full">Full (Do Not Route Beds)</option>
                        <option value="closed">Closed</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-navy-900">
                        Available Beds
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={stockDraft.bedsAvailable ?? 0}
                        onChange={(e) =>
                          setStockDraft((d) => ({ ...d, bedsAvailable: Number(e.target.value) }))
                        }
                        className="input-field font-mono"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-navy-900">
                        Total Bed Capacity
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={stockDraft.bedsTotal ?? 0}
                        onChange={(e) =>
                          setStockDraft((d) => ({ ...d, bedsTotal: Number(e.target.value) }))
                        }
                        className="input-field font-mono"
                      />
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-3">
                    {[
                      ['blanketsAvailable', 'Wool Blankets'],
                      ['clothingAvailable', 'Warm Clothing Kits'],
                      ['foodPacksAvailable', 'Hot Meal / Food Packs'],
                      ['waterUnitsAvailable', 'Drinking Water Units'],
                      ['heatingUnitsAvailable', 'Portable Heaters'],
                      ['medicalKitsAvailable', 'Cold-Care Medical Kits'],
                    ].map(([field, label]) => (
                      <div key={field}>
                        <label className="mb-1 block text-xs font-medium text-glacier-700">
                          {label}
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={stockDraft[field] ?? 0}
                          onChange={(e) =>
                            setStockDraft((d) => ({ ...d, [field]: Number(e.target.value) }))
                          }
                          className="input-field font-mono"
                        />
                      </div>
                    ))}
                  </div>

                  <div className="flex justify-end pt-2">
                    <button
                      type="button"
                      disabled={saveInventoryMutation.isPending}
                      onClick={() => saveInventoryMutation.mutate()}
                      className="btn-primary"
                    >
                      <Save className="h-4 w-4" />
                      {saveInventoryMutation.isPending ? 'Publishing...' : 'Publish Verified Stock Update'}
                    </button>
                  </div>
                </div>

                <div className="space-y-4 lg:col-span-5">
                  <div className="panel p-5 space-y-3">
                    <h3 className="text-sm font-semibold text-navy-900">
                      Incoming & Matched Allocations
                    </h3>
                    {(incomingRes?.requests || []).length === 0 ? (
                      <p className="py-6 text-center text-xs text-glacier-500">
                        No requests currently routed to this centre.
                      </p>
                    ) : (
                      <div className="max-h-[340px] space-y-3 overflow-y-auto pr-1">
                        {(incomingRes?.requests || []).map((r) => (
                          <div key={r._id} className="rounded-xl border border-glacier-200 p-3.5 text-xs space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <Link
                                to={`/requests/${r._id}`}
                                className="font-mono font-bold text-arctic-700 hover:underline"
                              >
                                {r.referenceCode}
                              </Link>
                              <div className="flex items-center gap-1.5">
                                <UrgencyBadge urgency={r.urgency} />
                                <RequestStatusBadge status={r.status} />
                              </div>
                            </div>
                            <p className="font-medium text-navy-900">
                              {CATEGORY_LABELS[r.category]} • {r.peopleCount} person(s)
                            </p>
                            <p className="text-glacier-600">
                              Allocation: <strong className="capitalize">{r.centerAllocationStatus}</strong>
                            </p>
                            {r.assignedCenterId === activeCenter._id &&
                              r.centerAllocationStatus === 'pending' && (
                                <div className="flex gap-2 pt-1">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      decisionMutation.mutate({
                                        requestId: r._id,
                                        decision: 'accept',
                                      })
                                    }
                                    className="btn-primary py-1.5 px-3 text-xs"
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5" /> Accept
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      decisionMutation.mutate({
                                        requestId: r._id,
                                        decision: 'reject',
                                        reason: 'Capacity changed locally',
                                      })
                                    }
                                    className="btn-secondary py-1.5 px-3 text-xs text-rose-700"
                                  >
                                    <XCircle className="h-3.5 w-3.5" /> Reject (Auto-Reroute)
                                  </button>
                                </div>
                              )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="panel p-5 space-y-2.5">
                    <h3 className="text-sm font-semibold text-navy-900">Recent Allocation History</h3>
                    {(incomingRes?.allocationHistory || []).length === 0 ? (
                      <p className="text-xs text-glacier-500">No allocation records yet.</p>
                    ) : (
                      <div className="space-y-2 text-xs">
                        {(incomingRes?.allocationHistory || []).slice(0, 6).map((a) => (
                          <div
                            key={a._id}
                            className="flex items-center justify-between border-b border-glacier-100 pb-2 last:border-0"
                          >
                            <span className="font-mono font-semibold text-navy-900">
                              {a.requestId?.referenceCode}
                            </span>
                            <span className="capitalize text-glacier-700">{a.status}</span>
                            <span className="text-glacier-500">{formatRelativeTime(a.createdAt)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
