import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { TopBar } from '../components/TopBar';
import { usePageSeo } from '../lib/seo';

export const PrivacyPage: React.FC = () => {
  usePageSeo({
    title: 'Privacy Policy — Two Strangers BD (2 Strangers)',
    description: 'Privacy Policy covering saved chat history, voice notes, WebRTC calls, and biometric face verification on Two Strangers BD.',
    path: '/privacy',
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

        <article className="rounded-3xl p-6 sm:p-8 ts-card space-y-5 text-xs sm:text-sm leading-relaxed">
          <div>
            <h1 className="text-2xl font-extrabold">Privacy Policy</h1>
            <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
              Last updated: 17 December 2026
            </p>
          </div>

          <p style={{ color: 'var(--text-secondary)' }}>
            This full-stack Two Strangers platform stores your chat sessions, filtered messages,
            voice messages, call duration logs, friends, and verification status in a dedicated
            SQLite database so your history and TrueLove profile persist across visits.
          </p>

          <section>
            <h2 className="font-extrabold text-base mb-1">1. Saved Chat History &amp; Voice Media</h2>
            <p style={{ color: 'var(--text-secondary)' }}>
              Text messages, reactions, seen timestamps, voice note audio files, and voice/video call
              records are stored in the server database and accessible in your History tab.
            </p>
          </section>

          <section>
            <h2 className="font-extrabold text-base mb-1">2. Biometric Face Verification</h2>
            <p style={{ color: 'var(--text-secondary)' }}>
              Face detection and gender/age estimation run locally in your browser using neural
              weights. Only your verification status, detected gender, estimated age, confidence
              score, and a hashed descriptor are saved to the database.
            </p>
          </section>

          <section>
            <h2 className="font-extrabold text-base mb-1">3. WebRTC Calls</h2>
            <p style={{ color: 'var(--text-secondary)' }}>
              Voice and video calls stream peer-to-peer over encrypted WebRTC channels. Only call
              metadata (start/end time, type, and duration) is logged for history and Chat-to-Earn
              calculations.
            </p>
          </section>
        </article>
      </div>
    </div>
  );
};
