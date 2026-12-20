import { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  ShieldAlert,
  MapPin,
  PhoneCall,
  CheckCircle2,
  Cpu,
  Navigation,
  Plus,
  X,
  Upload,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { FrostlineMap } from '../components/map/FrostlineMap';
import { WorkflowStepper } from '../components/ui/WorkflowStepper';
import {
  UrgencyBadge,
  RequestStatusBadge,
  OperatingStatusBadge,
  VerificationBadge,
} from '../components/ui/StatusBadge';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { CardSkeleton } from '../components/ui/Skeletons';
import { CATEGORY_LABELS, formatRelativeTime, getEffectiveVerification } from '../utils/formatters';

const requestSchema = z.object({
  category: z.enum([
    'emergency_shelter',
    'blankets',
    'warm_clothing',
    'food_water',
    'heating_assistance',
    'medical_assistance',
    'other',
  ]),
  peopleCount: z.coerce.number().int().min(1).max(100),
  urgency: z.enum(['low', 'medium', 'high', 'critical']),
  address: z.string().min(3, 'Enter your current street address or landmark'),
  city: z.string().min(2),
  region: z.string().min(2),
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  description: z.string().min(10, 'Describe your situation (at least 10 characters)'),
  contactName: z.string().min(2),
  contactPhone: z.string().min(7),
  blankets: z.coerce.number().int().min(0).default(0),
  warmClothing: z.coerce.number().int().min(0).default(0),
  foodPacks: z.coerce.number().int().min(0).default(0),
  heatingUnits: z.coerce.number().int().min(0).default(0),
});

export default function CitizenDashboard() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();

  const [showForm, setShowForm] = useState(searchParams.get('newRequest') === '1');
  const [attachmentFile, setAttachmentFile] = useState(null);
  const [attachmentPreviewUrl, setAttachmentPreviewUrl] = useState(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [cancelTarget, setCancelTarget] = useState(null);

  useEffect(() => {
    if (searchParams.get('newRequest') === '1') setShowForm(true);
  }, [searchParams]);

  useEffect(() => {
    if (!attachmentFile) {
      setAttachmentPreviewUrl(null);
      return;
    }
    const previewUrl = URL.createObjectURL(attachmentFile);
    setAttachmentPreviewUrl(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [attachmentFile]);

  const { data: requestsRes, isLoading: loadingRequests } = useQuery({
    queryKey: ['requests', 'citizen'],
    queryFn: async () => (await api.get('/requests?limit=25')).data,
  });

  const { data: resourcesRes } = useQuery({
    queryKey: ['resources', 'nearby'],
    queryFn: async () => (await api.get('/resources?lat=44.9778&lng=-93.265')).data,
  });

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(requestSchema),
    defaultValues: {
      category: 'emergency_shelter',
      peopleCount: 1,
      urgency: 'high',
      address: '1100 S 6th St, Minneapolis, MN',
      city: user?.city || 'Minneapolis',
      region: user?.region || 'Metro Core',
      lat: 44.974,
      lng: -93.254,
      contactName: user?.name || '',
      contactPhone: user?.phone || '',
      blankets: 2,
      warmClothing: 0,
      foodPacks: 2,
      heatingUnits: 0,
    },
  });

  useEffect(() => {
    if (user) {
      setValue('contactName', user.name || '');
      if (user.phone) setValue('contactPhone', user.phone);
      if (user.city) setValue('city', user.city);
      if (user.region) setValue('region', user.region);
    }
  }, [user, setValue]);

  const watchedLat = watch('lat');
  const watchedLng = watch('lng');

  const createMutation = useMutation({
    mutationFn: async (values) => {
      const formData = new FormData();
      formData.append('category', values.category);
      formData.append('peopleCount', String(values.peopleCount));
      formData.append('urgency', values.urgency);
      formData.append('address', values.address);
      formData.append('city', values.city);
      formData.append('region', values.region);
      formData.append('lat', String(values.lat));
      formData.append('lng', String(values.lng));
      formData.append('description', values.description);
      formData.append('contactName', values.contactName);
      formData.append('contactPhone', values.contactPhone);
      formData.append(
        'requiredSupplies',
        JSON.stringify({
          blankets: values.blankets,
          warmClothing: values.warmClothing,
          foodPacks: values.foodPacks,
          heatingUnits: values.heatingUnits,
        })
      );
      if (attachmentFile) {
        formData.append('attachment', attachmentFile);
      }
      return (
        await api.post('/requests', formData, {
          onUploadProgress: (progressEvent) => {
            if (!progressEvent.total) return;
            setUploadProgress(
              Math.min(100, Math.round((progressEvent.loaded * 100) / progressEvent.total))
            );
          },
        })
      ).data;
    },
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['requests'] });
      setShowForm(false);
      setAttachmentFile(null);
      setAttachmentPreviewUrl(null);
      setUploadProgress(0);
      reset();
      addToast({
        title: `Request ${res.request.referenceCode} Submitted`,
        message: res.matching?.recommended
          ? `Matched to ${res.matching.recommended.centerName} (Score ${res.matching.recommended.matchScore}/100).`
          : 'Request logged and queued for coordinator review.',
        variant: 'success',
      });
    },
    onError: (err) => {
      setUploadProgress(0);
      addToast({ title: 'Submission Failed', message: err.message, variant: 'error' });
    },
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, payload }) => api.patch(`/requests/${id}/status`, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['requests'] });
      setCancelTarget(null);
      addToast({ title: 'Request Updated', variant: 'success' });
    },
    onError: (err) => {
      addToast({ title: 'Update Failed', message: err.message, variant: 'error' });
    },
  });

  const useBrowserLocation = () => {
    if (!navigator.geolocation) {
      addToast({ title: 'Geolocation unavailable', variant: 'error' });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setValue('lat', Number(pos.coords.latitude.toFixed(5)));
        setValue('lng', Number(pos.coords.longitude.toFixed(5)));
        addToast({ title: 'Location updated from device GPS', variant: 'info' });
      },
      () => addToast({ title: 'Could not read device location', variant: 'error' })
    );
  };

  const requests = requestsRes?.data || [];
  const activeRequests = requests.filter((r) => !['resolved', 'cancelled'].includes(r.status));
  const historyRequests = requests.filter((r) => ['resolved', 'cancelled'].includes(r.status));
  const centers = resourcesRes?.data || [];
  const primaryActive = activeRequests[0] || null;

  return (
    <DashboardLayout
      title={`Welcome, ${user?.name || 'Resident'}`}
      subtitle="Submit emergency winter requests, view matched warming hubs, and track responder arrival."
      actionSlot={
        <button type="button" onClick={() => setShowForm((v) => !v)} className="btn-urgent">
          {showForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          {showForm ? 'Close Form' : 'Request Emergency Help'}
        </button>
      }
    >
      <div className="space-y-6">
        {showForm && (
          <div className="panel border-urgent-500/40 p-6">
            <div className="flex items-start justify-between gap-4 border-b border-glacier-100 pb-4">
              <div>
                <h2 className="text-base font-semibold text-navy-900">
                  New Winter Emergency Assistance Request
                </h2>
                <p className="text-xs text-glacier-500">
                  Frostline immediately evaluates verified shelters and supply stocks upon submission.
                </p>
              </div>
              <button
                type="button"
                onClick={useBrowserLocation}
                className="btn-secondary py-1.5 text-xs"
              >
                <MapPin className="h-3.5 w-3.5 text-arctic-600" />
                Use My GPS
              </button>
            </div>

            <form
              onSubmit={handleSubmit((vals) => createMutation.mutate(vals))}
              className="mt-5 grid gap-5 lg:grid-cols-12"
            >
              <div className="space-y-4 lg:col-span-7">
                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-navy-900">
                      Assistance Category
                    </label>
                    <select {...register('category')} className="input-field">
                      {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                        <option key={k} value={k}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-navy-900">
                      Urgency Level
                    </label>
                    <select {...register('urgency')} className="input-field">
                      <option value="critical">Critical (Life/Frost Risk)</option>
                      <option value="high">High (Urgent Today)</option>
                      <option value="medium">Medium</option>
                      <option value="low">Low</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-navy-900">
                      People Needing Help
                    </label>
                    <input type="number" min={1} max={100} {...register('peopleCount')} className="input-field" />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-navy-900">
                      Current Street Address / Landmark
                    </label>
                    <input {...register('address')} className="input-field" />
                    {errors.address && (
                      <p className="mt-1 text-xs text-red-600">{errors.address.message}</p>
                    )}
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-navy-900">City</label>
                    <input {...register('city')} className="input-field" />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-navy-900">
                    Situation Description
                  </label>
                  <textarea
                    rows={3}
                    {...register('description')}
                    className="input-field"
                    placeholder="Describe heating loss, exposure risk, mobility needs, or shelter constraints..."
                  />
                  {errors.description && (
                    <p className="mt-1 text-xs text-red-600">{errors.description.message}</p>
                  )}
                </div>

                <div className="grid gap-3 sm:grid-cols-4">
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-glacier-700">
                      Blankets Needed
                    </label>
                    <input type="number" min={0} {...register('blankets')} className="input-field" />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-glacier-700">
                      Warm Coats
                    </label>
                    <input type="number" min={0} {...register('warmClothing')} className="input-field" />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-glacier-700">
                      Meal Packs
                    </label>
                    <input type="number" min={0} {...register('foodPacks')} className="input-field" />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-glacier-700">
                      Heating Units
                    </label>
                    <input type="number" min={0} {...register('heatingUnits')} className="input-field" />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-navy-900">
                      Contact Name
                    </label>
                    <input {...register('contactName')} className="input-field" />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-navy-900">
                      Contact Phone
                    </label>
                    <input {...register('contactPhone')} className="input-field" />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-navy-900">
                      Photo (Optional)
                    </label>
                    <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-glacier-300 bg-glacier-50 px-3 py-2 text-xs text-glacier-700 hover:bg-glacier-100">
                      <Upload className="h-3.5 w-3.5" />
                      <span className="truncate">
                        {attachmentFile ? attachmentFile.name : 'Attach JPEG/PNG'}
                      </span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => setAttachmentFile(e.target.files?.[0] || null)}
                      />
                    </label>
                    {attachmentPreviewUrl && (
                      <div className="mt-2 overflow-hidden rounded-lg border border-glacier-200">
                        <img
                          src={attachmentPreviewUrl}
                          alt="Emergency evidence preview"
                          className="h-32 w-full object-cover"
                        />
                      </div>
                    )}
                    {uploadProgress > 0 && (
                      <div className="mt-2">
                        <div className="h-1.5 overflow-hidden rounded-full bg-glacier-100">
                          <div
                            className="h-full rounded-full bg-arctic-600 transition-all"
                            style={{ width: `${uploadProgress}%` }}
                          />
                        </div>
                        <p className="mt-1 text-[10px] text-glacier-500">
                          Upload {uploadProgress}%
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="space-y-3 lg:col-span-5">
                <p className="text-xs font-semibold text-navy-900">
                  Pin Exact Location (click map to adjust)
                </p>
                <FrostlineMap
                  height="265px"
                  center={[Number(watchedLat) || 44.974, Number(watchedLng) || -93.254]}
                  pickedLocation={{ lat: Number(watchedLat), lng: Number(watchedLng) }}
                  onPickLocation={({ lat, lng }) => {
                    setValue('lat', lat);
                    setValue('lng', lng);
                  }}
                  centers={centers}
                />
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block text-[11px] text-glacier-500">Latitude</label>
                    <input type="number" step="any" {...register('lat')} className="input-field font-mono text-xs" />
                  </div>
                  <div>
                    <label className="block text-[11px] text-glacier-500">Longitude</label>
                    <input type="number" step="any" {...register('lng')} className="input-field font-mono text-xs" />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={isSubmitting || createMutation.isPending}
                  className="btn-urgent w-full py-3"
                >
                  <ShieldAlert className="h-4 w-4" />
                  {createMutation.isPending ? 'Evaluating & Submitting...' : 'Submit & Find Nearest Help'}
                </button>
              </div>
            </form>
          </div>
        )}

        {loadingRequests ? (
          <CardSkeleton rows={4} />
        ) : primaryActive ? (
          <div className="panel p-6">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-glacier-100 pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-bold text-navy-900">
                    {primaryActive.referenceCode}
                  </span>
                  <UrgencyBadge urgency={primaryActive.urgency} />
                  <RequestStatusBadge status={primaryActive.status} />
                </div>
                <p className="mt-1 text-sm font-medium text-navy-900">
                  {CATEGORY_LABELS[primaryActive.category]} for {primaryActive.peopleCount} person(s)
                </p>
                <p className="text-xs text-glacier-500">{primaryActive.location?.address}</p>
              </div>

              <div className="flex flex-wrap gap-2">
                {['assigned', 'accepted', 'in_progress'].includes(primaryActive.status) && (
                  <button
                    type="button"
                    onClick={() =>
                      statusMutation.mutate({
                        id: primaryActive._id,
                        payload: {
                          status: 'resolved',
                          confirmedByCitizen: true,
                          notes: 'Citizen confirmed assistance received.',
                        },
                      })
                    }
                    className="btn-primary py-2 text-xs"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Confirm Help Received
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setCancelTarget(primaryActive)}
                  className="btn-secondary py-2 text-xs text-rose-700 hover:bg-rose-50"
                >
                  Cancel Request
                </button>
              </div>
            </div>

            <div className="py-5">
              <WorkflowStepper status={primaryActive.status} />
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <div className="rounded-xl border border-arctic-200 bg-arctic-50/50 p-4">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-arctic-700">
                    <Cpu className="h-3.5 w-3.5" />
                    {primaryActive.assignedCenterId ? 'Assigned Resource Center' : 'Recommended Resource Match'}
                  </span>
                  {primaryActive.matchScore && (
                    <span className="rounded bg-navy-900 px-2 py-0.5 font-mono text-[11px] font-semibold text-white">
                      Score {primaryActive.matchScore}/100
                    </span>
                  )}
                </div>

                {(primaryActive.assignedCenterId || primaryActive.recommendedCenterId) ? (() => {
                  const matchedCenter = primaryActive.assignedCenterId || primaryActive.recommendedCenterId;
                  const matchedVerification = getEffectiveVerification(matchedCenter);
                  return (
                    <div className="mt-2 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-navy-900">
                          {matchedCenter.name}
                        </p>
                        <Link
                          to={`/resources/${matchedCenter._id}`}
                          className="shrink-0 text-xs font-semibold text-arctic-700 hover:underline"
                        >
                          Center Details →
                        </Link>
                      </div>
                      <p className="text-xs text-glacier-700">
                        {matchedCenter.address}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        <VerificationBadge
                          status={matchedVerification}
                          isSimulated={matchedCenter.isSimulated}
                        />
                        {matchedCenter.lastUpdatedAt && (
                          <span className="text-[11px] text-glacier-500">
                            Stock updated {formatRelativeTime(matchedCenter.lastUpdatedAt)}
                          </span>
                        )}
                      </div>
                      {matchedVerification !== 'verified' && (
                        <p className="rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-900">
                          Note: Match score reflects weighted criteria, but this listing&apos;s live availability is currently {matchedVerification === 'outdated' ? 'overdue (>12h)' : 'unverified'}. Confirm capacity before traveling.
                        </p>
                      )}
                      {primaryActive.matchExplanation && (
                        <p className="text-xs text-glacier-700 leading-relaxed">
                          {primaryActive.matchExplanation}
                        </p>
                      )}
                      {primaryActive.alternativeCenters?.length > 0 && (
                        <div className="pt-2 text-[11px] text-glacier-500">
                          Backup option: {primaryActive.alternativeCenters[0].centerName} (
                          {primaryActive.alternativeCenters[0].distanceKm} km)
                        </div>
                      )}
                    </div>
                  );
                })() : (
                  <p className="mt-2 text-xs text-glacier-600">
                    Awaiting center allocation by coordinator.
                  </p>
                )}
              </div>

              <div className="rounded-xl border border-glacier-200 bg-glacier-50 p-4 space-y-3">
                <div>
                  <p className="text-xs font-semibold text-navy-900">Assigned Volunteer Responder</p>
                  {primaryActive.assignedVolunteerId ? (
                    <div className="mt-1.5 flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium text-navy-900">
                          {primaryActive.assignedVolunteerId.userId?.name || 'Verified Responder'}
                        </p>
                        <p className="text-xs text-glacier-500 capitalize">
                          Vehicle: {primaryActive.assignedVolunteerId.vehicleType?.replace('_', ' ')}
                        </p>
                      </div>
                      <span className="rounded-md bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-700">
                        {primaryActive.status === 'assigned'
                          ? 'Awaiting Acceptance'
                          : primaryActive.status === 'accepted'
                          ? 'Accepted'
                          : primaryActive.status === 'in_progress'
                          ? 'En Route / Assisting'
                          : 'Dispatched'}
                      </span>
                    </div>
                  ) : (
                    <p className="mt-1 text-xs text-glacier-500">
                      Awaiting volunteer claim or Emergency Coordinator dispatch.
                    </p>
                  )}
                </div>

                <div className="border-t border-glacier-200 pt-2.5 text-xs">
                  <p className="flex items-center gap-1.5 font-semibold text-navy-900">
                    <PhoneCall className="h-3.5 w-3.5 text-urgent-600" />
                    Immediate Life-Safety Contact
                  </p>
                  <p className="mt-1 text-glacier-600">
                    If experiencing acute hypothermia or medical emergency, call <strong>911</strong> immediately. Regional Cold-Weather Line: <strong>211 (Simulated Demo)</strong>.
                  </p>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <EmptyState
            icon={ShieldAlert}
            title="No active winter assistance requests"
            description="If you or someone nearby needs warming shelter, blankets, warm clothing, or heating help, submit an emergency request above."
            action={
              <button type="button" onClick={() => setShowForm(true)} className="btn-urgent">
                Request Emergency Help
              </button>
            }
          />
        )}

        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7 space-y-3">
            <h2 className="text-sm font-semibold text-navy-900">
              Nearby Verified Warming Centres & Your Requests
            </h2>
            <FrostlineMap height="380px" centers={centers} requests={activeRequests} />
          </div>

          <div className="lg:col-span-5 space-y-3">
            <h2 className="text-sm font-semibold text-navy-900">
              Available Resources Nearby ({centers.length})
            </h2>
            <div className="max-h-[380px] space-y-2.5 overflow-y-auto pr-1">
              {centers.map((c) => {
                const coords = c.location?.coordinates;
                const dirUrl = coords
                  ? `https://www.openstreetmap.org/directions?to=${coords[1]}%2C${coords[0]}`
                  : '#';
                return (
                  <div key={c._id} className="panel p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <Link
                          to={`/resources/${c._id}`}
                          className="text-sm font-semibold text-navy-900 hover:text-arctic-700 hover:underline"
                        >
                          {c.name}
                        </Link>
                        <p className="text-xs text-glacier-500">
                          {c.address} {c.distanceKm !== undefined ? `• ${c.distanceKm} km` : ''}
                        </p>
                      </div>
                      <OperatingStatusBadge status={c.operatingStatus} />
                    </div>
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                      <VerificationBadge status={getEffectiveVerification(c)} isSimulated={c.isSimulated} />
                      <a
                        href={dirUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-arctic-700 hover:underline"
                      >
                        <Navigation className="h-3 w-3" /> Directions
                      </a>
                    </div>
                    {c.inventory && (
                      <div className="mt-2.5 flex flex-wrap gap-3 border-t border-glacier-100 pt-2 text-[11px] text-glacier-700">
                        <span>Beds: <strong>{c.inventory.bedsAvailable}</strong></span>
                        <span>Blankets: <strong>{c.inventory.blanketsAvailable}</strong></span>
                        <span>Coats: <strong>{c.inventory.clothingAvailable}</strong></span>
                        <span>Meals: <strong>{c.inventory.foodPacksAvailable}</strong></span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="panel overflow-hidden">
          <div className="border-b border-glacier-100 px-5 py-3.5">
            <h2 className="text-sm font-semibold text-navy-900">Request History</h2>
          </div>
          {historyRequests.length === 0 && activeRequests.length === 0 ? (
            <div className="p-6 text-center text-xs text-glacier-500">No request history yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-glacier-50 text-[11px] uppercase tracking-wider text-glacier-500">
                  <tr>
                    <th className="px-5 py-3">Ref</th>
                    <th className="px-5 py-3">Category</th>
                    <th className="px-5 py-3">Urgency</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3">Matched Center</th>
                    <th className="px-5 py-3">Submitted</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-glacier-100">
                  {requests.map((r) => (
                    <tr key={r._id} className="hover:bg-glacier-50/60">
                      <td className="px-5 py-3 font-mono font-semibold text-navy-900">
                        <Link to={`/requests/${r._id}`} className="text-arctic-700 hover:underline">
                          {r.referenceCode}
                        </Link>
                      </td>
                      <td className="px-5 py-3">{CATEGORY_LABELS[r.category]}</td>
                      <td className="px-5 py-3"><UrgencyBadge urgency={r.urgency} /></td>
                      <td className="px-5 py-3"><RequestStatusBadge status={r.status} /></td>
                      <td className="px-5 py-3 text-glacier-700">
                        {(r.assignedCenterId || r.recommendedCenterId)?.name || 'Pending'}
                      </td>
                      <td className="px-5 py-3 text-glacier-500">{formatRelativeTime(r.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Cancel Emergency Request?"
        description={`Are you sure you want to cancel ${cancelTarget?.referenceCode}? Any reserved shelter beds or supplies will be released immediately.`}
        confirmLabel="Yes, Cancel Request"
        variant="urgent"
        loading={statusMutation.isPending}
        onClose={() => setCancelTarget(null)}
        onConfirm={() =>
          statusMutation.mutate({
            id: cancelTarget._id,
            payload: { status: 'cancelled', notes: 'Cancelled by citizen.' },
          })
        }
      />
    </DashboardLayout>
  );
}
