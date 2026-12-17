import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { TopBar } from '../components/TopBar';
import { usePageSeo } from '../lib/seo';

export const SafetyPage: React.FC = () => {
  usePageSeo({
    title: 'Safety Guide — Two Strangers BD (2 Strangers)',
    description: 'How Two Strangers BD keeps text, voice, video calls, and TrueLove Mode safe.',
    path: '/safety',
  });
  return (
    <div className="min-h-screen pt-16 pb-14 px-4">
      <TopBar />
      <div className="mx-auto max-w-2xl space-y-5">
        <div className="flex items-center justify-between">
          <Link to="/" className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold ts-card">
            <ArrowLeft className="h-4 w-4" /> Back to Two Strangers
          </Link>
          <Link to="/help" className="text-xs font-bold underline" style={{ color: 'var(--accent)' }}>
            Help Center
          </Link>
        </div>

        <article className="rounded-3xl p-6 sm:p-8 ts-card space-y-6 text-sm leading-relaxed">
          <div>
            <h1 className="text-2xl font-extrabold">How we keep chats safe</h1>
            <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
              Last updated: 17 December 2026
            </p>
            <p className="mt-3 text-xs sm:text-sm" style={{ color: 'var(--text-secondary)' }}>
              Two Strangers is built for friendly, respectful conversations. Every message passes
              through automatic client &amp; server safety checks, while Face Verification and TrueLove
              Mode keep verified dating spaces authentic.
            </p>
          </div>

          <section className="space-y-2">
            <h2 className="text-base font-extrabold">1. Six-step strike ladder</h2>
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              Severe or explicit words across English, Bangla, and Banglish are blocked before
              delivery and move you up a transparent 6-step ladder: Warning → Final Warning → 1h Ban
              → 24h Ban → 7d Ban → Permanent Ban.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-extrabold">2. Automatic contact &amp; scam redaction</h2>
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              Phone numbers (English or Bangla digits), links, email addresses, and @handles are
              automatically hidden as <code>***</code>, and scam warnings appear if someone asks
              for bKash, Nagad, or recharge.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-extrabold flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              3. Face Verification &amp; TrueLove Mode
            </h2>
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              Our Tinder-style biometric scanner runs live liveness checks and gender/age estimation
              right in your browser, unlocking Verified Status, opposite verified gender filtering
              in TrueLove Mode, and the Chat-to-Earn reward program for Female Verified Users.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-extrabold">4. Saved History, Reports &amp; Blocks</h2>
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              Your chats, voice messages, and call logs are saved to the SQLite database so you can
              revisit them in <Link to="/history" className="underline">History</Link>. Reporting
              saves a snapshot for moderation review and blocks the user for 30 days.
            </p>
          </section>
        </article>
      </div>
    </div>
  );
};
