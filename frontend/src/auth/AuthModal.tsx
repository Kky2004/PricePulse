import React, { useEffect, useState } from 'react';
import { Modal } from '../ui/Modal';
import { TextField } from '../ui/TextField';
import { Button } from '../ui/Button';
import { useAuth } from './AuthContext';

interface AuthModalProps {
  mode: 'login' | 'signup' | null;
  onClose: () => void;
  onSwitch: (mode: 'login' | 'signup') => void;
}

/** The server's {detail} message if there is one, else a plain fallback. */
function errorMessage(err: any, fallback: string): string {
  const detail = err?.response?.data?.detail;
  if (typeof detail === 'string') return detail;
  if (!err?.response) return 'Could not reach PricePulse. Check your connection and try again.';
  return fallback;
}

export function AuthModal({ mode, onClose, onSwitch }: AuthModalProps) {
  const { login, signup } = useAuth();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ fullName?: string; email?: string; password?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);

  // Fresh form each time it opens or switches; keep the email when switching.
  useEffect(() => {
    setErrors({});
    setPassword('');
    if (mode === null) {
      setFullName('');
      setEmail('');
    }
  }, [mode]);

  const isSignup = mode === 'signup';

  const validate = () => {
    const next: typeof errors = {};
    if (isSignup && !fullName.trim()) next.fullName = 'Enter your name.';
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) next.email = 'Enter an email address like name@example.com.';
    if (!password) next.password = 'Enter your password.';
    else if (isSignup && password.length < 8) next.password = 'Use at least 8 characters.';
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    setBusy(true);
    try {
      if (isSignup) await signup(fullName.trim(), email.trim(), password);
      else await login(email.trim(), password);
    } catch (err) {
      setErrors({ form: errorMessage(err, isSignup ? 'Could not create your account.' : 'Could not log you in.') });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={mode !== null}
      onClose={onClose}
      title={isSignup ? 'Create an account' : 'Log in'}
      description={isSignup ? 'Your searches are saved to your account.' : 'Log in to see your search history.'}
    >
      <form onSubmit={submit} noValidate className="space-y-4">
        {errors.form && (
          <p role="alert" className="rounded-control bg-error-bg px-3 py-2.5 text-sm text-error-fg">
            {errors.form}
          </p>
        )}
        {isSignup && (
          <TextField
            label="Full name"
            autoComplete="name"
            value={fullName}
            maxLength={100}
            onChange={(e) => setFullName(e.target.value)}
            error={errors.fullName}
          />
        )}
        <TextField
          label="Email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={errors.email}
        />
        <TextField
          label="Password"
          type="password"
          revealable
          autoComplete={isSignup ? 'new-password' : 'current-password'}
          hint={isSignup ? 'At least 8 characters.' : undefined}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={errors.password}
        />
        <div className="flex items-center gap-4 pt-1">
          <Button type="submit" disabled={busy} className="flex-1">
            {busy ? (isSignup ? 'Creating account…' : 'Logging in…') : isSignup ? 'Create account' : 'Log in'}
          </Button>
          <Button variant="link" onClick={onClose}>
            Cancel
          </Button>
        </div>
        <p className="text-sm text-muted">
          {isSignup ? 'Already have an account? ' : 'New to PricePulse? '}
          <button type="button" className="font-semibold text-brand hover:underline" onClick={() => onSwitch(isSignup ? 'login' : 'signup')}>
            {isSignup ? 'Log in' : 'Create an account'}
          </button>
        </p>
      </form>
    </Modal>
  );
}
