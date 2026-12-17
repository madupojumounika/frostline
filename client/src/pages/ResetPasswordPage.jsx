import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Snowflake } from 'lucide-react';
import { api } from '../services/api';
import { useToast } from '../context/ToastContext';

const schema = z.object({
  token: z.string().min(10, 'Valid reset token required'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { addToast } = useToast();
  const [error, setError] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { token: searchParams.get('token') || '' },
  });

  const onSubmit = async (values) => {
    setError('');
    try {
      await api.post('/auth/reset-password', values);
      addToast({
        title: 'Password updated',
        message: 'You can now sign in with your new password.',
        variant: 'success',
      });
      navigate('/login');
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-glacier-50 px-4">
      <div className="w-full max-w-md space-y-6">
        <Link to="/" className="flex items-center justify-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-navy-900 text-arctic-200">
            <Snowflake className="h-4 w-4" />
          </div>
          <span className="text-base font-bold text-navy-900">Frostline</span>
        </Link>

        <div className="panel p-6">
          <h1 className="text-xl font-semibold text-navy-900">Set new password</h1>
          <form onSubmit={handleSubmit(onSubmit)} className="mt-5 space-y-4">
            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {error}
              </div>
            )}
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-navy-900">Reset Token</label>
              <input {...register('token')} className="input-field font-mono text-xs" />
              {errors.token && <p className="mt-1 text-xs text-red-600">{errors.token.message}</p>}
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-navy-900">New Password</label>
              <input type="password" {...register('password')} className="input-field" />
              {errors.password && (
                <p className="mt-1 text-xs text-red-600">{errors.password.message}</p>
              )}
            </div>
            <button type="submit" disabled={isSubmitting} className="btn-primary w-full">
              {isSubmitting ? 'Updating...' : 'Update Password'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
