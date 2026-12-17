import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Save, KeyRound, ShieldCheck, User } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { DashboardLayout } from '../components/layout/DashboardLayout';

const profileSchema = z.object({
  name: z.string().min(2, 'Full name is required'),
  phone: z.string().min(7, 'Valid phone number is required'),
  city: z.string().min(2, 'City is required'),
  region: z.string().min(2, 'Region is required'),
  vehicleType: z.enum(['none', 'sedan', 'awd_suv', 'van', 'truck']).optional(),
  maxDistanceKm: z.coerce.number().min(1).max(150).optional(),
  skillsText: z.string().optional(),
});

const passwordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password required'),
  newPassword: z.string().min(8, 'New password must be at least 8 characters'),
});

export default function SettingsPage() {
  const { user, volunteerProfile, refreshMe } = useAuth();
  const { addToast } = useToast();
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPass, setSavingPass] = useState(false);

  const profileForm = useForm({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      name: user?.name || '',
      phone: user?.phone || '',
      city: user?.city || 'Minneapolis',
      region: user?.region || 'Metro Core',
      vehicleType: volunteerProfile?.vehicleType || 'awd_suv',
      maxDistanceKm: volunteerProfile?.maxDistanceKm || 20,
      skillsText: (volunteerProfile?.skills || []).join(', '),
    },
  });

  const passwordForm = useForm({
    resolver: zodResolver(passwordSchema),
  });

  const onSaveProfile = async (vals) => {
    setSavingProfile(true);
    try {
      const payload = {
        name: vals.name,
        phone: vals.phone,
        city: vals.city,
        region: vals.region,
      };
      if (user?.role === 'volunteer') {
        payload.vehicleType = vals.vehicleType;
        payload.maxDistanceKm = vals.maxDistanceKm;
        payload.skills = (vals.skillsText || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
      }
      await api.patch('/auth/profile', payload);
      await refreshMe();
      addToast({
        title: 'Profile Updated',
        message: 'Your contact and operational settings have been saved.',
        variant: 'success',
      });
    } catch (err) {
      addToast({ title: 'Update Failed', message: err.message, variant: 'error' });
    } finally {
      setSavingProfile(false);
    }
  };

  const onChangePassword = async (vals) => {
    setSavingPass(true);
    try {
      await api.post('/auth/change-password', vals);
      passwordForm.reset();
      addToast({
        title: 'Password Changed',
        message: 'Your new password is active immediately.',
        variant: 'success',
      });
    } catch (err) {
      addToast({ title: 'Password Error', message: err.message, variant: 'error' });
    } finally {
      setSavingPass(false);
    }
  };

  return (
    <DashboardLayout
      title="Account Settings & Profile"
      subtitle="Manage contact details, operational region, responder preferences, and security."
    >
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          <form onSubmit={profileForm.handleSubmit(onSaveProfile)} className="panel space-y-4 p-6">
            <div className="flex items-center gap-2 border-b border-glacier-100 pb-3">
              <User className="h-4 w-4 text-arctic-700" />
              <h2 className="text-sm font-semibold text-navy-900">Profile & Operational Region</h2>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-navy-900">Full Name</label>
                <input {...profileForm.register('name')} className="input-field" />
                {profileForm.formState.errors.name && (
                  <p className="mt-1 text-xs text-red-600">
                    {profileForm.formState.errors.name.message}
                  </p>
                )}
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-navy-900">Phone</label>
                <input {...profileForm.register('phone')} className="input-field" />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-navy-900">City</label>
                <input {...profileForm.register('city')} className="input-field" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-navy-900">Region</label>
                <select {...profileForm.register('region')} className="input-field">
                  <option value="Metro Core">Metro Core</option>
                  <option value="Metro North">Metro North</option>
                  <option value="Metro South">Metro South</option>
                  <option value="East Metro">East Metro</option>
                </select>
              </div>
            </div>

            {user?.role === 'volunteer' && (
              <div className="space-y-4 border-t border-glacier-100 pt-4">
                <p className="text-xs font-semibold text-arctic-700">Volunteer Dispatch Preferences</p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-navy-900">
                      Vehicle Type
                    </label>
                    <select {...profileForm.register('vehicleType')} className="input-field">
                      <option value="awd_suv">AWD / 4WD SUV</option>
                      <option value="van">Cargo / Passenger Van</option>
                      <option value="truck">Pickup Truck</option>
                      <option value="sedan">Winter-Equipped Sedan</option>
                      <option value="none">On Foot / Transit</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-navy-900">
                      Max Radius (km)
                    </label>
                    <input
                      type="number"
                      {...profileForm.register('maxDistanceKm')}
                      className="input-field"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-navy-900">
                    Skills (comma-separated)
                  </label>
                  <input {...profileForm.register('skillsText')} className="input-field" />
                </div>
              </div>
            )}

            <div className="flex justify-end pt-2">
              <button type="submit" disabled={savingProfile} className="btn-primary text-xs">
                <Save className="h-3.5 w-3.5" />
                {savingProfile ? 'Saving...' : 'Save Profile Changes'}
              </button>
            </div>
          </form>
        </div>

        <div className="space-y-6 lg:col-span-5">
          <div className="panel p-6 space-y-3 text-xs">
            <div className="flex items-center gap-2 border-b border-glacier-100 pb-3">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              <h2 className="text-sm font-semibold text-navy-900">Access & Role Summary</h2>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-glacier-500">Account Email</span>
              <span className="font-mono font-medium text-navy-900">{user?.email}</span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-glacier-500">Assigned Role</span>
              <span className="rounded bg-arctic-50 px-2 py-0.5 font-semibold capitalize text-arctic-700">
                {user?.role}
              </span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-glacier-500">Onboarding Status</span>
              <span className="font-medium text-emerald-700">
                {user?.onboardingCompleted ? 'Completed' : 'Pending'}
              </span>
            </div>
          </div>

          <form onSubmit={passwordForm.handleSubmit(onChangePassword)} className="panel space-y-4 p-6">
            <div className="flex items-center gap-2 border-b border-glacier-100 pb-3">
              <KeyRound className="h-4 w-4 text-arctic-700" />
              <h2 className="text-sm font-semibold text-navy-900">Change Password</h2>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-navy-900">
                Current Password
              </label>
              <input
                type="password"
                {...passwordForm.register('currentPassword')}
                className="input-field"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-navy-900">New Password</label>
              <input
                type="password"
                {...passwordForm.register('newPassword')}
                className="input-field"
              />
              {passwordForm.formState.errors.newPassword && (
                <p className="mt-1 text-xs text-red-600">
                  {passwordForm.formState.errors.newPassword.message}
                </p>
              )}
            </div>
            <button type="submit" disabled={savingPass} className="btn-secondary w-full text-xs">
              {savingPass ? 'Updating...' : 'Update Password'}
            </button>
          </form>
        </div>
      </div>
    </DashboardLayout>
  );
}
