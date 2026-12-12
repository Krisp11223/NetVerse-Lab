import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { AuthLayoutCard } from '../../components/auth/AuthLayoutCard';
import { getAuthConfigurationStatus } from '../../services';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setSubmitError(null);

    if (!email.trim()) {
      setEmailError('Email address is required.');
      return;
    }
    if (!EMAIL_REGEX.test(email.trim())) {
      setEmailError('Enter a valid email address.');
      return;
    }
    setEmailError(null);

    const authStatus = getAuthConfigurationStatus();
    if (!authStatus.configured) {
      setSubmitError(
        'Password recovery emails cannot be sent because no authentication backend is configured.',
      );
    }
  };

  return (
    <AuthLayoutCard
      title="Forgot your password?"
      subtitle="Enter your account email to request a password reset link when authentication is connected."
      footer={
        <div className="flex items-center justify-center gap-4">
          <Link to="/login" className="font-semibold text-sky-600 hover:underline dark:text-sky-400">
            Back to Sign In
          </Link>
          <span aria-hidden="true">·</span>
          <Link to="/reset-password" className="text-slate-600 hover:underline dark:text-slate-300">
            Reset Password Screen
          </Link>
        </div>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {submitError && (
          <div
            role="alert"
            className="rounded-lg border border-red-300 bg-red-50 px-3 py-2.5 text-xs text-red-800 dark:border-red-900/70 dark:bg-red-950/50 dark:text-red-200"
          >
            {submitError}
          </div>
        )}

        <div className="space-y-1.5">
          <label htmlFor="forgot-email" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
            Email address
          </label>
          <input
            id="forgot-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="engineer@example.com"
            aria-invalid={Boolean(emailError)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-[#0B1120] dark:text-white dark:placeholder:text-slate-500"
          />
          {emailError && (
            <p className="text-xs text-red-600 dark:text-red-400">{emailError}</p>
          )}
        </div>

        <button
          type="submit"
          className="inline-flex w-full items-center justify-center rounded-lg bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
        >
          Request Reset Link
        </button>
      </form>
    </AuthLayoutCard>
  );
}
