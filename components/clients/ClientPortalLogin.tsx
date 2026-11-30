'use client';

import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useSearchParams } from 'next/navigation';
import { FormEvent, useState } from 'react';
import { portalFadeUp, portalVariants } from './portal-motion';
import {
  portalAlertSuccess,
  portalAlertWarning,
  portalBody,
  portalBtnPrimary,
  portalInput,
  portalLabel,
  portalTaskCard,
} from './portal-ui';

export function ClientPortalLogin() {
  const searchParams = useSearchParams();
  const expired = searchParams.get('error') === 'expired';
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reduce = useReducedMotion();
  const reveal = portalVariants(!!reduce, portalFadeUp);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/clients/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      if (!res.ok) {
        setError('Could not send a link right now. Please try again.');
        return;
      }
      setSent(true);
    } catch {
      setError('Could not send a link right now. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AnimatePresence mode="wait" initial={false}>
      {sent ? (
        <motion.div
          key="sent"
          className={`${portalTaskCard} mt-8 max-w-lg`}
          variants={reveal}
          initial="hidden"
          animate="show"
          exit="exit"
        >
          <p className={portalAlertSuccess}>Check your inbox.</p>
          <p className={`${portalBody} mt-4`}>
            If that email is on file, we sent a link to your portal. It expires in 30
            minutes.
          </p>
        </motion.div>
      ) : (
        <motion.form
          key="login"
          onSubmit={handleSubmit}
          className={`${portalTaskCard} mt-8 max-w-lg`}
          variants={reveal}
          initial="hidden"
          animate="show"
          exit="exit"
        >
          {expired ? (
            <p className={`${portalAlertWarning} mb-4`}>
              That link is invalid or expired. Enter your email and we&apos;ll send a new
              one.
            </p>
          ) : null}
          {error ? <p className={`${portalAlertWarning} mb-4`}>{error}</p> : null}
          <label className={portalLabel} htmlFor="client-email">
            Email
          </label>
          <input
            id="client-email"
            type="email"
            name="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@company.com"
            className={portalInput}
          />
          <p className={`${portalBody} mt-3`}>
            Use your client email. We’ll send you a secure sign-in link.
          </p>
          <button type="submit" className={`${portalBtnPrimary} mt-5`} disabled={submitting}>
            {submitting ? 'Sending…' : 'Email my sign-in link'}
          </button>
        </motion.form>
      )}
    </AnimatePresence>
  );
}
