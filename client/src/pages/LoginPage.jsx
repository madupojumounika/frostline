import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { motion } from 'framer-motion';
import { ArrowRight, KeyRound, Eye, EyeOff, User, Truck, Building2, Shield } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { AuthSlideShowcase } from '../components/auth/AuthSlideShowcase';
import { ROLE_DASHBOARD_PATH } from '../utils/formatters';

const loginSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

const DEMO_ACCOUNTS = [
  { label: 'Citizen', email: 'citizen@frostline.demo', icon: User, accent: 'text-orange-600 bg-orange-50 border-orange-200' },
  { label: 'Volunteer', email: 'volunteer@frostline.demo', icon: Truck, accent: 'text-cyan-700 bg-cyan-50 border-cyan-200' },
  { label: 'Provider', email: 'provider@frostline.demo', icon: Building2, accent: 'text-emerald-700 bg-emerald-50 border-emerald-200' },
  { label: 'Coordinator', email: 'admin@frostline.demo', icon: Shield, accent: 'text-blue-700 bg-blue-50 border-blue-200' },
];

export default function LoginPage() {
  const { login } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [selectedDemo, setSelectedDemo] = useState('');

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (values) => {
    setServerError('');
    try {
      const user = await login(values);
      addToast({
        title: `Signed in as ${user.name}`,
        message: `Entering ${user.role} workspace.`,
        variant: 'success',
      });
      if (!user.onboardingCompleted) {
        navigate('/onboarding');
      } else {
        navigate(ROLE_DASHBOARD_PATH[user.role] || '/dashboard/citizen');
      }
    } catch (err) {
      setServerError(err.message);
    }
  };

  const fillDemo = (email) => {
    setSelectedDemo(email);
    setValue('email', email, { shouldValidate: true });
    setValue('password', 'FrostlineDemo!2026', { shouldValidate: true });
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-12">
      <div className="lg:col-span-6">
        <AuthSlideShowcase />
      </div>

      <div className="flex items-center justify-center bg-[#F4F9FD] px-6 py-12 lg:col-span-6">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="w-full max-w-md space-y-6"
        >
          <div className="flex items-center justify-between">
            <div className="inline-flex rounded-full border border-slate-200 bg-white p-1 text-xs shadow-subtle">
              <span className="rounded-full bg-navy-900 px-4 py-1.5 font-semibold text-white">
                Sign In
              </span>
              <Link
                to="/register"
                className="rounded-full px-4 py-1.5 font-medium text-slate-600 transition hover:text-navy-900"
              >
                Create Account
              </Link>
            </div>
            <Link to="/emergency-help" className="text-xs font-semibold text-orange-600 hover:underline">
              Need Urgent Help?
            </Link>
          </div>

          <div>
            <h1 className="text-2xl font-bold tracking-tight text-navy-900">
              Welcome back to Frostline
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Access your coordination workspace or use a seeded demo role below.
            </p>
          </div>

          <form onSubmit={handleSubmit(onSubmit)} className="panel space-y-4 p-6">
            {serverError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                {serverError}
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-navy-900">Email address</label>
              <input
                type="email"
                {...register('email')}
                className="input-field"
                placeholder="you@organization.org"
              />
              {errors.email && <p className="mt-1 text-xs text-red-600">{errors.email.message}</p>}
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="text-xs font-semibold text-navy-900">Password</label>
                <Link to="/forgot-password" className="text-xs font-medium text-arctic-600 hover:underline">
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  {...register('password')}
                  className="input-field pr-10"
                  placeholder="••••••••"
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

            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-navy-900 to-blue-800 px-5 py-3 text-sm font-semibold text-white shadow-md transition hover:brightness-110 disabled:opacity-50"
            >
              {isSubmitting ? 'Signing in...' : 'Sign In to Workspace'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <div className="rounded-2xl border border-cyan-200/80 bg-white p-4 shadow-subtle">
            <div className="flex items-center justify-between text-xs font-semibold text-navy-900">
              <span className="inline-flex items-center gap-1.5">
                <KeyRound className="h-3.5 w-3.5 text-cyan-600" />
                Quick-Fill Demo Sandbox Roles
              </span>
              <span className="font-mono text-[10px] text-slate-500">1-Click Fill</span>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {DEMO_ACCOUNTS.map((acc) => {
                const Icon = acc.icon;
                const active = selectedDemo === acc.email;
                return (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => fillDemo(acc.email)}
                    className={`flex items-center gap-2.5 rounded-xl border p-2.5 text-left transition ${
                      active
                        ? 'border-navy-900 bg-cyan-50/70 ring-1 ring-navy-900'
                        : 'border-slate-200 bg-slate-50/60 hover:border-cyan-400 hover:bg-white'
                    }`}
                  >
                    <div className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${acc.accent}`}>
                      <Icon className="h-3.5 w-3.5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-navy-900">{acc.label}</p>
                      <p className="truncate font-mono text-[10px] text-slate-500">{acc.email}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
