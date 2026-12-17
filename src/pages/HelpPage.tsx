import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Plus, Minus, CheckCircle2 } from 'lucide-react';
import { Logo } from '../components/Logo';
import { TopBar } from '../components/TopBar';
import { apiUrl } from '../lib/api';
import { usePageSeo } from '../lib/seo';

const FAQS = [
  {
    q: 'How does Two Strangers work?',
    a: 'Tap Start chatting, confirm you are 18 or older and agree to the rules. We connect you with one random person who is also online. Chat via text, voice messages, or WebRTC voice/video calls. Tap Next twice to meet someone new.',
  },
  {
    q: 'Is it free? Do I need an account?',
    a: 'Yes, it is free with no mandatory signup. Optional Tinder-style Face Verification unlocks Verified Perks, TrueLove Dating Mode, and Chat-to-Earn for Verified Female users.',
  },
  {
    q: 'Are my chats saved?',
    a: 'Yes! Unlike the temporary mode, this full-stack edition securely saves your chat sessions, voice messages, and call logs in SQLite so you can revisit them anytime in the History page.',
  },
  {
    q: 'How does TrueLove Mode work?',
    a: 'Face-verified users unlock TrueLove Mode, set a dating profile with interests and intent, and can restrict searches specifically toward opposite verified genders.',
  },
  {
    q: 'How does Chat to Earn work for Female Verified Users?',
    a: 'After passing face verification as Female, you automatically earn BDT rewards for active chat messages, voice notes, voice/video calls, and TrueLove matches, with withdrawals via bKash, Nagad, or Rocket.',
  },
  {
    q: 'How do I report or block someone?',
    a: 'During a chat, open the three-dot menu at the top right and tap Report stranger or Block. Reporting saves the recent messages for moderation review and finds you someone new.',
  },
  {
    q: 'How do I keep in touch with a stranger?',
    a: 'When you both send 10 friendly messages, a "Not strangers anymore?" card appears. If both tap Stay in touch, they are added to Your friends.',
  },
  {
    q: 'Why was my message not sent, or shown with ***?',
    a: 'Messages are checked automatically. Phone numbers, links, emails, and @handles are hidden with ***, and severe/explicit words are blocked.',
  },
];

export const HelpPage: React.FC = () => {
  usePageSeo({
    title: 'Help Center — Two Strangers BD (2 Strangers)',
    description: 'Answers to common questions about Two Strangers BD, voice & video calls, TrueLove Mode, and Chat to Earn.',
    path: '/help',
  });
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  const [tab, setTab] = useState<'contact' | 'feature' | 'report'>('contact');
  const [topic, setTopic] = useState('General question');
  const [incidentTime, setIncidentTime] = useState('');
  const [message, setMessage] = useState('');
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) return;
    const res = await fetch(apiUrl('/api/help'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: tab, topic, message, email, incidentTime }),
    });
    if (res.ok) {
      setSent(true);
      setMessage('');
    }
  };

  return (
    <div className="min-h-screen pt-16 pb-14 px-4">
      <TopBar />
      <div className="mx-auto max-w-2xl space-y-6">
        <Link to="/" className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold ts-card">
          <ArrowLeft className="h-4 w-4" />
          Back to Two Strangers
        </Link>

        <div className="rounded-3xl p-7 text-center ts-card">
          <div className="flex justify-center mb-3">
            <Logo size={42} />
          </div>
          <h1 className="text-2xl font-extrabold">Help Center</h1>
          <p className="mt-1.5 text-sm" style={{ color: 'var(--text-secondary)' }}>
            Answers to common questions, and a quick way to reach us.
          </p>
          <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
            প্রশ্ন, মতামত বা রিপোর্ট? আমরা সাহায্য করতে আছি।
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <a href="#questions" className="rounded-full px-3.5 py-1.5 text-xs font-bold ts-surface">Common questions</a>
            <button type="button" onClick={() => setTab('contact')} className="rounded-full px-3.5 py-1.5 text-xs font-bold ts-surface cursor-pointer">Contact us</button>
            <button type="button" onClick={() => setTab('feature')} className="rounded-full px-3.5 py-1.5 text-xs font-bold ts-surface cursor-pointer">Request a feature</button>
            <button type="button" onClick={() => setTab('report')} className="rounded-full px-3.5 py-1.5 text-xs font-bold ts-surface cursor-pointer">Report</button>
          </div>
        </div>

        <section id="questions" className="space-y-2.5">
          <h2 className="text-base font-extrabold px-1">Common questions</h2>
          {FAQS.map((item, idx) => (
            <div key={item.q} className="rounded-2xl ts-card overflow-hidden">
              <button
                type="button"
                onClick={() => setOpenIdx(openIdx === idx ? null : idx)}
                className="flex w-full items-center justify-between px-5 py-4 text-left text-sm font-bold cursor-pointer"
              >
                <span>{item.q}</span>
                {openIdx === idx ? (
                  <Minus className="h-4 w-4 shrink-0 text-emerald-400" />
                ) : (
                  <Plus className="h-4 w-4 shrink-0 text-emerald-400" />
                )}
              </button>
              {openIdx === idx && (
                <div className="px-5 pb-4 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  {item.a}
                </div>
              )}
            </div>
          ))}
        </section>

        <section id="write" className="rounded-3xl p-6 ts-card">
          <h2 className="text-base font-extrabold mb-3">Write to us</h2>
          <div className="flex gap-2 mb-4">
            {[
              { id: 'contact', label: 'Contact us' },
              { id: 'feature', label: 'Request a feature' },
              { id: 'report', label: 'Report' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTab(t.id as typeof tab);
                  setSent(false);
                }}
                className={`rounded-full px-3.5 py-1.5 text-xs font-bold cursor-pointer ${
                  tab === t.id ? 'ts-btn-primary' : 'ts-surface'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {sent ? (
            <div className="rounded-2xl p-5 text-center ts-surface">
              <CheckCircle2 className="mx-auto mb-2 h-8 w-8 text-emerald-400" />
              <div className="text-sm font-extrabold">Thank you, it is sent.</div>
              <p className="mt-1 text-xs" style={{ color: 'var(--text-secondary)' }}>We read every message.</p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3">
              {tab === 'contact' && (
                <select
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  className="w-full rounded-xl border px-3 py-2.5 text-xs outline-none"
                  style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                >
                  <option>General question</option>
                  <option>Problem with the site</option>
                  <option>Privacy or data request</option>
                  <option>Something else</option>
                </select>
              )}
              {tab === 'report' && (
                <input
                  value={incidentTime}
                  onChange={(e) => setIncidentTime(e.target.value)}
                  placeholder="When did it happen? (optional)"
                  className="w-full rounded-xl border px-3 py-2.5 text-xs outline-none"
                  style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                />
              )}
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                rows={4}
                maxLength={4000}
                placeholder="Your message"
                className="w-full rounded-xl border p-3 text-xs outline-none"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Your email (needed, so we can reply to you)"
                className="w-full rounded-xl border px-3 py-2.5 text-xs outline-none"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              />
              <button type="submit" className="w-full rounded-full py-3 text-xs font-extrabold ts-btn-primary cursor-pointer">
                Send
              </button>
            </form>
          )}
        </section>
      </div>
    </div>
  );
};
