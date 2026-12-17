import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { TopBar } from '../components/TopBar';
import { usePageSeo } from '../lib/seo';

export const TermsPage: React.FC = () => {
  usePageSeo({
    title: 'Terms of Use — Two Strangers BD (2 Strangers)',
    description: 'Community rules and Terms of Use for Two Strangers BD.',
    path: '/terms',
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
            <h1 className="text-2xl font-extrabold">Terms of Use</h1>
            <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
              Last updated: 17 December 2026
            </p>
          </div>

          <section>
            <h2 className="font-extrabold text-base mb-1">1. Who can use it</h2>
            <p style={{ color: 'var(--text-secondary)' }}>
              You must be 18 or older. If you are under 18, do not use Two Strangers.
            </p>
          </section>

          <section>
            <h2 className="font-extrabold text-base mb-1">2. Community rules</h2>
            <ul className="list-disc pl-5 space-y-1" style={{ color: 'var(--text-secondary)' }}>
              <li>Be respectful. No harassment, threats, bullying or hate.</li>
              <li>No sexual content. Do not send or ask for it.</li>
              <li>Do not share or ask for personal details such as phone numbers, social media, addresses or links.</li>
              <li>No spam, ads, scams or selling. Nothing illegal under the laws of Bangladesh.</li>
              <li>No fake face verification attempts or bots.</li>
            </ul>
          </section>

          <section>
            <h2 className="font-extrabold text-base mb-1">3. Voice, Video &amp; TrueLove Mode</h2>
            <p style={{ color: 'var(--text-secondary)' }}>
              The same community rules apply to voice messages, voice calls, video calls, and
              TrueLove verified dating chats. Abuse during calls results in immediate bans.
            </p>
          </section>

          <section>
            <h2 className="font-extrabold text-base mb-1">4. Chat to Earn Rewards</h2>
            <p style={{ color: 'var(--text-secondary)' }}>
              Verified Female users earn BDT credits for genuine, rule-compliant chats, voice notes,
              and calls. Fraudulent self-farming or spam forfeits rewards.
            </p>
          </section>
        </article>
      </div>
    </div>
  );
};
