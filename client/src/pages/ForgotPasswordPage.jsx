import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Snowflake, MailCheck } from 'lucide-react';
import { api } from '../services/api';

const schema = z.object({
  email: z.string().email('Enter a valid email address'),
});

export default function ForgotPasswordPage() {
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema) });

  const onSubmit = async (values) => {
    setError('');
    try {
      const { data } = await api.post('/auth/forgot-password', values);
      setResult(data);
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
          <h1 className="text-xl font-semibold text-navy-900">Reset your password</h1>
          <p className="mt-1 text-xs text-glacier-500">
            Enter your account email to generate a secure password reset token.
          </p>

          {result ? (
            <div className="mt-5 space-y-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900">
              <div className="flex items-center gap-2 font-semibold">
                <MailCheck className="h-4 w-4 text-emerald-700" />
                <span>Reset Instructions Generated</span>
              </div>
              <p>{result.message}</p>
              {result.devResetToken && (
                <div className="rounded border border-emerald-300 bg-white p-2.5">
                  <p className="font-semibold text-navy-900">Development Reset Token:</p>
                  <code className="mt-1 block break-all font-mono text-[11px] text-arctic-700">
                    {result.devResetToken}
                  </code>
                  <Link
                    to={`/reset-password?token=${result.devResetToken}`}
                    className="mt-2 inline-block font-semibold text-arctic-600 hover:underline"
                  >
                    Proceed to Reset Password →
                  </Link>
                </div>
              )}
            </div>
          ) : (
            <form onSubmit={handleSubmit(onSubmit)} className="mt-5 space-y-4">
              {error && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {error}
                </div>
              )}
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-navy-900">Email</label>
                <input type="email" {...register('email')} className="input-field" />
                {errors.email && <p className="mt-1 text-xs text-red-600">{errors.email.message}</p>}
              </div>
              <button type="submit" disabled={isSubmitting} className="btn-primary w-full">
                {isSubmitting ? 'Sending...' : 'Request Reset Token'}
              </button>
            </form>
          )}

          <div className="mt-4 text-center">
            <Link to="/login" className="text-xs font-medium text-glacier-500 hover:text-navy-900">
              Back to sign in
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
