import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Snowflake, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ROLE_DASHBOARD_PATH } from '../utils/formatters';

const schema = z.object({
  phone: z.string().min(7, 'Valid emergency phone required'),
  city: z.string().min(2, 'City required'),
  region: z.string().min(2, 'Region required'),
  vehicleType: z.enum(['none', 'sedan', 'awd_suv', 'van', 'truck']).optional(),
  maxDistanceKm: z.coerce.number().min(1).max(150).optional(),
  skillsText: z.string().optional(),
});

export default function OnboardingPage() {
  const { user, completeOnboarding } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const [error, setError] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      phone: user?.phone || '',
      city: user?.city || 'Minneapolis',
      region: user?.region || 'Metro Core',
      vehicleType: 'awd_suv',
      maxDistanceKm: 20,
      skillsText: 'Winter Transport, Supply Delivery',
    },
  });

  const onSubmit = async (values) => {
    setError('');
    try {
      const payload = {
        phone: values.phone,
        city: values.city,
        region: values.region,
      };
      if (user?.role === 'volunteer') {
        payload.vehicleType = values.vehicleType;
        payload.maxDistanceKm = values.maxDistanceKm;
        payload.skills = (values.skillsText || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
      }
      const updatedUser = await completeOnboarding(payload);
      addToast({
        title: 'Onboarding complete',
        message: 'Welcome to your Frostline coordination console.',
        variant: 'success',
      });
      navigate(ROLE_DASHBOARD_PATH[updatedUser.role] || '/dashboard/citizen');
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-glacier-50 px-4 py-10">
      <div className="panel w-full max-w-lg p-6 sm:p-8">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-navy-900 text-arctic-200">
            <Snowflake className="h-4 w-4" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-navy-900">Role-Based Onboarding</h1>
            <p className="text-xs capitalize text-glacier-500">
              Configuring workspace for: {user?.role}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-navy-900">
              Primary Contact Phone
            </label>
            <input {...register('phone')} className="input-field" />
            {errors.phone && <p className="mt-1 text-xs text-red-600">{errors.phone.message}</p>}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-navy-900">City</label>
              <input {...register('city')} className="input-field" />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-navy-900">Region</label>
              <select {...register('region')} className="input-field">
                <option value="Metro Core">Metro Core</option>
                <option value="Metro North">Metro North</option>
                <option value="Metro South">Metro South</option>
                <option value="East Metro">East Metro</option>
              </select>
            </div>
          </div>

          {user?.role === 'volunteer' && (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-navy-900">
                    Vehicle Type
                  </label>
                  <select {...register('vehicleType')} className="input-field">
                    <option value="awd_suv">AWD / 4WD SUV</option>
                    <option value="van">Cargo / Passenger Van</option>
                    <option value="truck">Pickup Truck</option>
                    <option value="sedan">Winter-Equipped Sedan</option>
                    <option value="none">On Foot / Transit</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-navy-900">
                    Max Dispatch Radius (km)
                  </label>
                  <input type="number" {...register('maxDistanceKm')} className="input-field" />
                </div>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-navy-900">
                  Response Skills (comma-separated)
                </label>
                <input {...register('skillsText')} className="input-field" />
              </div>
            </>
          )}

          <button type="submit" disabled={isSubmitting} className="btn-primary w-full">
            <CheckCircle2 className="h-4 w-4" />
            {isSubmitting ? 'Saving...' : 'Complete Setup & Enter Console'}
          </button>
        </form>
      </div>
    </div>
  );
}
