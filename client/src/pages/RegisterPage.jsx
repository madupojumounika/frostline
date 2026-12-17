import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowRight,
  ArrowLeft,
  User,
  Truck,
  Building2,
  Shield,
  Eye,
  EyeOff,
  CheckCircle2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { AuthSlideShowcase } from '../components/auth/AuthSlideShowcase';

const registerSchema = z.object({
  name: z.string().min(2, 'Full name is required'),
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(8, 'Minimum 8 characters'),
  role: z.enum(['citizen', 'volunteer', 'provider', 'admin']),
  phone: z.string().min(7, 'Phone number is required'),
  city: z.string().min(2, 'City is required'),
  region: z.string().min(2, 'Region is required'),
});

const ROLE_OPTIONS = [
  {
    id: 'citizen',
    title: 'Citizen / Seeking Help',
    desc: 'Request warming shelter, blankets, heating, or emergency support and track live help.',
    icon: User,
    badge: 'from-orange-500 to-rose-500',
  },
  {
    id: 'volunteer',
    title: 'Volunteer Responder',
    desc: 'Toggle availability, accept nearby dispatches, and navigate directly to residents.',
    icon: Truck,
    badge: 'from-cyan-500 to-blue-600',
  },
  {
    id: 'provider',
    title: 'Resource Provider',
    desc: 'Manage warming shelter beds, blankets, food packs, and confirm incoming allocations.',
    icon: Building2,
    badge: 'from-emerald-500 to-teal-600',
  },
  {
    id: 'admin',
    title: 'Emergency Coordinator',
    desc: 'Operate the regional command map, verify centres, and oversee critical dispatches.',
    icon: Shield,
    badge: 'from-blue-600 to-indigo-700',
  },
];

export default function RegisterPage() {
  const [searchParams] = useSearchParams();
  const initialRole = searchParams.get('role');
  const validInitial = ['citizen', 'volunteer', 'provider', 'admin'].includes(initialRole)
    ? initialRole
    : 'citizen';

  const { register: registerUser } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [serverError, setServerError] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      role: validInitial,
      city: 'Minneapolis',
      region: 'Metro Core',
    },
  });

  const selectedRole = watch('role');

  const onSubmit = async (values) => {
    setServerError('');
    try {
      const user = await registerUser(values);
      addToast({
        title: 'Account created',
        message: 'Complete brief role onboarding to enter your workspace.',
        variant: 'success',
      });
      if (!user.onboardingCompleted) {
        navigate('/onboarding');
      } else {
        navigate('/dashboard/citizen');
      }
    } catch (err) {
      setServerError(err.message);
    }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-12">
      <div className="lg:col-span-6">
        <AuthSlideShowcase />
      </div>

      <div className="flex items-center justify-center bg-[#F4F9FD] px-6 py-12 lg:col-span-6">
        <div className="w-full max-w-lg space-y-6">
          <div className="flex items-center justify-between">
            <div className="inline-flex rounded-full border border-slate-200 bg-white p-1 text-xs shadow-subtle">
              <Link
                to="/login"
                className="rounded-full px-4 py-1.5 font-medium text-slate-600 transition hover:text-navy-900"
              >
                Sign In
              </Link>
              <span className="rounded-full bg-navy-900 px-4 py-1.5 font-semibold text-white">
                Create Account
              </span>
            </div>

            <div className="flex items-center gap-1.5 font-mono text-[11px] font-semibold text-cyan-800">
              <span>Step {step} of 2</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setStep(1)}
              className={`h-1.5 rounded-full transition ${
                step >= 1 ? 'bg-gradient-to-r from-cyan-500 to-blue-600' : 'bg-slate-200'
              }`}
              aria-label="Step 1: Choose role"
            />
            <button
              type="button"
              onClick={() => setStep(2)}
              className={`h-1.5 rounded-full transition ${
                step === 2 ? 'bg-gradient-to-r from-emerald-500 to-teal-500' : 'bg-slate-200'
              }`}
              aria-label="Step 2: Account details"
            />
          </div>

          <form onSubmit={handleSubmit(onSubmit)} className="panel overflow-hidden p-6 sm:p-7">
            {serverError && (
              <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                {serverError}
              </div>
            )}

            <AnimatePresence mode="wait">
              {step === 1 ? (
                <motion.div
                  key="step1"
                  initial={{ opacity: 0, x: -16 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 16 }}
                  transition={{ duration: 0.25 }}
                  className="space-y-5"
                >
                  <div>
                    <h1 className="text-xl font-bold text-navy-900">
                      How will you use Frostline?
                    </h1>
                    <p className="mt-1 text-xs text-slate-600">
                      Select a role to unlock its dedicated tools, map layers, and workflow permissions.
                    </p>
                  </div>

                  <div className="space-y-2.5">
                    {ROLE_OPTIONS.map((opt) => {
                      const Icon = opt.icon;
                      const active = selectedRole === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setValue('role', opt.id)}
                          className={`flex w-full items-start gap-3.5 rounded-2xl border p-4 text-left transition ${
                            active
                              ? 'border-navy-900 bg-cyan-50/60 ring-1 ring-navy-900 shadow-subtle'
                              : 'border-slate-200 bg-white hover:border-cyan-400'
                          }`}
                        >
                          <div
                            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${opt.badge} text-white shadow-sm`}
                          >
                            <Icon className="h-5 w-5" />
                          </div>
                          <div className="flex-1">
                            <div className="flex items-center justify-between">
                              <p className="text-sm font-semibold text-navy-900">{opt.title}</p>
                              {active && <CheckCircle2 className="h-4 w-4 text-emerald-600" />}
                            </div>
                            <p className="mt-0.5 text-xs text-slate-600">{opt.desc}</p>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-navy-900 to-blue-800 px-5 py-3 text-sm font-semibold text-white shadow-md transition hover:brightness-110"
                  >
                    Continue with {ROLE_OPTIONS.find((r) => r.id === selectedRole)?.title}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </motion.div>
              ) : (
                <motion.div
                  key="step2"
                  initial={{ opacity: 0, x: 16 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -16 }}
                  transition={{ duration: 0.25 }}
                  className="space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <h1 className="text-xl font-bold text-navy-900">Your Account Details</h1>
                      <p className="mt-0.5 text-xs capitalize text-cyan-700 font-medium">
                        Role selected: {selectedRole}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-navy-900"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" /> Change Role
                    </button>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-navy-900">Full Name</label>
                      <input {...register('name')} className="input-field" placeholder="Jordan Mercer" />
                      {errors.name && <p className="mt-1 text-xs text-red-600">{errors.name.message}</p>}
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-navy-900">Email</label>
                      <input
                        type="email"
                        {...register('email')}
                        className="input-field"
                        placeholder="jordan@example.org"
                      />
                      {errors.email && <p className="mt-1 text-xs text-red-600">{errors.email.message}</p>}
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-navy-900">Password</label>
                      <div className="relative">
                        <input
                          type={showPassword ? 'text' : 'password'}
                          {...register('password')}
                          className="input-field pr-10"
                          placeholder="Min 8 characters"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          className="absolute right-3 top-2.5 text-slate-400 hover:text-navy-900"
                          aria-label="Toggle password visibility"
                        >
                          {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                      {errors.password && (
                        <p className="mt-1 text-xs text-red-600">{errors.password.message}</p>
                      )}
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-navy-900">Phone</label>
                      <input {...register('phone')} className="input-field" placeholder="+1 (612) 555-0199" />
                      {errors.phone && <p className="mt-1 text-xs text-red-600">{errors.phone.message}</p>}
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-navy-900">City</label>
                      <input {...register('city')} className="input-field" />
                      {errors.city && <p className="mt-1 text-xs text-red-600">{errors.city.message}</p>}
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-navy-900">
                        Operational Region
                      </label>
                      <select {...register('region')} className="input-field">
                        <option value="Metro Core">Metro Core</option>
                        <option value="Metro North">Metro North</option>
                        <option value="Metro South">Metro South</option>
                        <option value="East Metro">East Metro</option>
                      </select>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-cyan-600 to-blue-700 px-5 py-3 text-sm font-semibold text-white shadow-md transition hover:brightness-110 disabled:opacity-50"
                  >
                    {isSubmitting ? 'Creating Account...' : 'Create Account & Continue'}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </form>
        </div>
      </div>
    </div>
  );
}
