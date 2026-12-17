import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  ShieldAlert,
  PhoneCall,
  MapPin,
  Navigation,
  ArrowRight,
  CheckCircle2,
  Snowflake,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { PublicNavbar } from '../components/layout/PublicNavbar';
import { FrostlineMap } from '../components/map/FrostlineMap';
import { OperatingStatusBadge, VerificationBadge } from '../components/ui/StatusBadge';
import { CATEGORY_LABELS } from '../utils/formatters';

const emergencyIntakeSchema = z.object({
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
  address: z.string().min(3, 'Street address or landmark is required'),
  city: z.string().min(2),
  region: z.string().min(2),
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  description: z.string().min(10, 'Describe the situation (at least 10 characters)'),
  contactName: z.string().min(2, 'Your name is required'),
  contactPhone: z.string().min(7, 'Phone number is required'),
  email: z.string().email('Valid email required to track your request'),
  password: z.string().min(8, 'Create a password (min 8 characters) to track your request'),
});

export default function EmergencyHelpPage() {
  const { user, register: registerUser, login } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState('');

  const { data: publicData } = useQuery({
    queryKey: ['public-overview'],
    queryFn: async () => (await api.get('/public/overview')).data,
  });

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(emergencyIntakeSchema),
    defaultValues: {
      category: 'emergency_shelter',
      peopleCount: 1,
      urgency: 'critical',
      address: '1100 S 6th St, Minneapolis, MN',
      city: 'Minneapolis',
      region: 'Metro Core',
      lat: 44.974,
      lng: -93.254,
      contactName: user?.name || '',
      contactPhone: user?.phone || '',
      email: user?.email || '',
      password: '',
    },
  });

  const watchedLat = watch('lat');
  const watchedLng = watch('lng');

  const centers = publicData?.centers || [];
  const openCenters = centers.filter((c) => c.operatingStatus !== 'closed' && c.operatingStatus !== 'full');

  const useBrowserLocation = () => {
    if (!navigator.geolocation) {
      addToast({ title: 'Geolocation not supported', variant: 'error' });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setValue('lat', Number(pos.coords.latitude.toFixed(5)));
        setValue('lng', Number(pos.coords.longitude.toFixed(5)));
        addToast({ title: 'Coordinates updated from GPS', variant: 'success' });
      },
      () => addToast({ title: 'Unable to read GPS location', variant: 'error' })
    );
  };

  const onSubmit = async (vals) => {
    setServerError('');
    setSubmitting(true);
    try {
      if (!user) {
        await registerUser({
          name: vals.contactName,
          email: vals.email,
          password: vals.password,
          role: 'citizen',
          phone: vals.contactPhone,
          city: vals.city,
          region: vals.region,
        });
      }

      const formData = new FormData();
      formData.append('category', vals.category);
      formData.append('peopleCount', String(vals.peopleCount));
      formData.append('urgency', vals.urgency);
      formData.append('address', vals.address);
      formData.append('city', vals.city);
      formData.append('region', vals.region);
      formData.append('lat', String(vals.lat));
      formData.append('lng', String(vals.lng));
      formData.append('description', vals.description);
      formData.append('contactName', vals.contactName);
      formData.append('contactPhone', vals.contactPhone);
      formData.append('requiredSupplies', JSON.stringify({ blankets: vals.peopleCount }));

      const { data } = await api.post('/requests', formData);
      addToast({
        title: `Emergency Request ${data.request.referenceCode} Active`,
        message: data.matching?.recommended
          ? `Matched with ${data.matching.recommended.centerName}.`
          : 'Request logged and sent to coordinators.',
        variant: 'success',
      });
      navigate('/dashboard/citizen');
    } catch (err) {
      setServerError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoResidentQuickStart = async () => {
    setSubmitting(true);
    try {
      await login({ email: 'citizen@frostline.demo', password: 'FrostlineDemo!2026' });
      navigate('/dashboard/citizen?newRequest=1');
    } catch (err) {
      setServerError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F9FD] text-navy-900">
      <PublicNavbar />

      <div className="border-b border-orange-200 bg-gradient-to-r from-orange-600 to-rose-600 px-4 py-3 text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
          <div className="flex items-center gap-2 font-semibold">
            <PhoneCall className="h-4 w-4 shrink-0" />
            <span>
              Life-threatening cold exposure or medical emergency? Call <strong>911</strong> immediately.
            </span>
          </div>
          <span className="font-mono text-[11px] bg-white/15 rounded-full px-3 py-0.5">
            Simulated Demo Environment — Regional Helpline: 211
          </span>
        </div>
      </div>

      <main className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold uppercase tracking-wider text-orange-600">
              <Snowflake className="h-3.5 w-3.5" /> Immediate Winter Assistance
            </span>
            <h1 className="mt-1 text-3xl font-bold tracking-tight text-navy-900">
              Get Emergency Help Now
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Submit a winter assistance request to be matched with verified warming centres and nearby volunteers, or head straight to an open hub below.
            </p>
          </div>

          {!user && (
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={handleDemoResidentQuickStart}
                disabled={submitting}
                className="btn-secondary text-xs"
              >
                Use Demo Citizen Account
              </button>
              <Link to="/login" className="btn-primary text-xs">
                Sign In to Existing Account
              </Link>
            </div>
          )}
        </div>

        <div className="grid gap-8 lg:grid-cols-12">
          <div className="panel border-orange-300/70 p-6 lg:col-span-7">
            <div className="flex items-center justify-between border-b border-glacier-100 pb-4">
              <div>
                <h2 className="text-base font-semibold text-navy-900">
                  Submit Winter Assistance Request
                </h2>
                <p className="text-xs text-glacier-500">
                  Matched immediately against verified shelter capacity and stock.
                </p>
              </div>
              <button type="button" onClick={useBrowserLocation} className="btn-secondary py-1.5 text-xs">
                <MapPin className="h-3.5 w-3.5 text-arctic-600" /> Use GPS
              </button>
            </div>

            <form onSubmit={handleSubmit(onSubmit)} className="mt-5 space-y-4">
              {serverError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                  {serverError}
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-navy-900">Category</label>
                  <select {...register('category')} className="input-field">
                    {Object.entries(CATEGORY_LABELS).map(([k, lbl]) => (
                      <option key={k} value={k}>
                        {lbl}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-navy-900">Urgency</label>
                  <select {...register('urgency')} className="input-field">
                    <option value="critical">Critical</option>
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-navy-900">People</label>
                  <input type="number" min={1} max={100} {...register('peopleCount')} className="input-field" />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-navy-900">
                    Current Address / Landmark
                  </label>
                  <input {...register('address')} className="input-field" />
                  {errors.address && <p className="mt-1 text-xs text-red-600">{errors.address.message}</p>}
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-navy-900">City</label>
                  <input {...register('city')} className="input-field" />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-navy-900">
                  Describe Your Situation
                </label>
                <textarea
                  rows={3}
                  {...register('description')}
                  className="input-field"
                  placeholder="Describe heating loss, exposure risk, mobility needs, or supplies required..."
                />
                {errors.description && (
                  <p className="mt-1 text-xs text-red-600">{errors.description.message}</p>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-navy-900">Contact Name</label>
                  <input {...register('contactName')} className="input-field" placeholder="Full Name" />
                  {errors.contactName && (
                    <p className="mt-1 text-xs text-red-600">{errors.contactName.message}</p>
                  )}
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-navy-900">Contact Phone</label>
                  <input {...register('contactPhone')} className="input-field" placeholder="+1 (612) 555-0199" />
                  {errors.contactPhone && (
                    <p className="mt-1 text-xs text-red-600">{errors.contactPhone.message}</p>
                  )}
                </div>
              </div>

              {!user && (
                <div className="grid gap-4 rounded-xl border border-cyan-200 bg-cyan-50/50 p-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-navy-900">
                      Tracking Email
                    </label>
                    <input type="email" {...register('email')} className="input-field" placeholder="you@example.org" />
                    {errors.email && <p className="mt-1 text-xs text-red-600">{errors.email.message}</p>}
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-navy-900">
                      Quick Tracking Password
                    </label>
                    <input type="password" {...register('password')} className="input-field" placeholder="Min 8 characters" />
                    {errors.password && <p className="mt-1 text-xs text-red-600">{errors.password.message}</p>}
                  </div>
                </div>
              )}

              <button type="submit" disabled={submitting} className="btn-urgent w-full py-3">
                <ShieldAlert className="h-4 w-4" />
                {submitting ? 'Submitting & Evaluating Match...' : 'Submit & Find Nearest Help'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          </div>

          <div className="space-y-4 lg:col-span-5">
            <FrostlineMap
              height="280px"
              center={[Number(watchedLat) || 44.974, Number(watchedLng) || -93.254]}
              pickedLocation={{ lat: Number(watchedLat), lng: Number(watchedLng) }}
              onPickLocation={({ lat, lng }) => {
                setValue('lat', lat);
                setValue('lng', lng);
              }}
              centers={centers}
            />

            <div className="panel p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-navy-900">
                  Open Warming Centres Right Now ({openCenters.length})
                </h3>
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Live Stock
                </span>
              </div>

              <div className="max-h-[300px] space-y-2.5 overflow-y-auto pr-1">
                {openCenters.map((c) => {
                  const coords = c.location?.coordinates;
                  const dirUrl = coords
                    ? `https://www.openstreetmap.org/directions?to=${coords[1]}%2C${coords[0]}`
                    : '#';
                  return (
                    <div key={c._id} className="rounded-xl border border-glacier-200 p-3.5 text-xs space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          to={`/resources/${c._id}`}
                          className="font-semibold text-navy-900 hover:text-arctic-700 hover:underline"
                        >
                          {c.name}
                        </Link>
                        <OperatingStatusBadge status={c.operatingStatus} />
                      </div>
                      <p className="text-glacier-500">{c.address}</p>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <VerificationBadge status={c.verificationStatus} isSimulated={c.isSimulated} />
                        <a
                          href={dirUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-arctic-700 hover:underline"
                        >
                          <Navigation className="h-3 w-3" /> Directions
                        </a>
                      </div>
                      {c.inventory && (
                        <div className="flex gap-3 border-t border-glacier-100 pt-2 font-mono text-[11px] text-navy-900">
                          <span>Beds: {c.inventory.bedsAvailable}</span>
                          <span>Blankets: {c.inventory.blanketsAvailable}</span>
                          <span>Meals: {c.inventory.foodPacksAvailable}</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
