import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import { TopBar } from '../components/TopBar';
import { apiUrl } from '../lib/api';
import { usePageSeo } from '../lib/seo';

const CHOICES: Record<string, string[]> = {
  'A problem': [
    'Chat disconnects suddenly',
    'Site is slow or not loading',
    'Waiting too long to find someone',
    'Messages not sending',
    'Friends not working',
    'Something else',
  ],
  'An idea': [
    'Match by interests',
    'Site in Bangla',
    'Voice messages',
    'TrueLove Dating improvements',
    'Group chat',
    'Something else',
  ],
  General: ['Love it', "It's okay", 'Not for me', 'Something else'],
};

export const FeedbackPage: React.FC = () => {
  usePageSeo({
    title: 'Feedback — Two Strangers BD (2 Strangers)',
    description: 'Share feedback, feature requests, or bug reports for Two Strangers BD.',
    path: '/feedback',
  });
  const [category, setCategory] = useState<'A problem' | 'An idea' | 'General'>('An idea');
  const [choice, setChoice] = useState('Voice messages');
  const [comment, setComment] = useState('');
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(apiUrl('/api/feedback'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ category, choice, comment }),
    });
    if (res.ok) setDone(true);
  };

  return (
    <div className="min-h-screen pt-16 pb-12 px-4">
      <TopBar />
      <div className="mx-auto max-w-lg space-y-5">
        <Link to="/" className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold ts-card">
          <ArrowLeft className="h-4 w-4" />
          Back to Two Strangers
        </Link>

        <div className="rounded-3xl p-6 sm:p-7 ts-card">
          <h1 className="text-2xl font-extrabold">Tell us what you think</h1>
          <p className="mt-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
            Tap what fits best. You can add your own words too. It takes 20 seconds.
          </p>

          {done ? (
            <div className="py-8 text-center space-y-3">
              <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-400" />
              <div className="text-base font-extrabold">Thank you!</div>
              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                We read all feedback and use it to decide what to fix and build next.
              </p>
              <div className="flex justify-center gap-2 pt-2">
                <Link to="/" className="rounded-full px-4 py-2 text-xs font-bold ts-btn-primary">
                  Back to chatting
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setDone(false);
                    setComment('');
                  }}
                  className="rounded-full px-4 py-2 text-xs font-bold ts-surface cursor-pointer"
                >
                  Send more
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-5 space-y-5">
              <div>
                <div className="mb-2 text-xs font-bold">1. What is it about?</div>
                <div className="grid grid-cols-3 gap-2">
                  {(['A problem', 'An idea', 'General'] as const).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => {
                        setCategory(c);
                        setChoice(CHOICES[c][0]);
                      }}
                      className={`rounded-xl py-2 text-xs font-bold cursor-pointer ${
                        category === c ? 'ts-btn-primary' : 'ts-surface'
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-2 text-xs font-bold">2. Pick the closest</div>
                <div className="flex flex-wrap gap-2">
                  {CHOICES[category].map((item) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setChoice(item)}
                      className={`rounded-full px-3 py-1.5 text-xs font-semibold border cursor-pointer ${
                        choice === item
                          ? 'border-emerald-400 bg-emerald-500/15 text-emerald-300'
                          : 'border-white/10 ts-surface'
                      }`}
                    >
                      {item}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-2 text-xs font-bold">3. In your words (optional)</div>
                <textarea
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  maxLength={500}
                  rows={3}
                  placeholder="Write anything here..."
                  className="w-full rounded-2xl border p-3 text-xs outline-none"
                  style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                />
                <div className="mt-1 text-right text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  Phone numbers and links are hidden. {comment.length} / 500
                </div>
              </div>

              <button type="submit" className="w-full rounded-full py-3 text-sm font-extrabold ts-btn-primary cursor-pointer">
                Send feedback
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
