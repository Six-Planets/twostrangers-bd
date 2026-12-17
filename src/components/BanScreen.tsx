import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { apiUrl } from '../lib/api';
import type { BanStatus } from '../types';

export const BanScreen: React.FC<{ ban: BanStatus }> = ({ ban }) => {
  const { deviceId, setBan } = useApp();
  const [appealOpen, setAppealOpen] = useState(false);
  const [appealText, setAppealText] = useState('');
  const [submitted, setSubmitted] = useState(ban.appeal_status === 'pending');
  const [countdown, setCountdown] = useState({ days: 0, hours: 0, min: 0, sec: 0 });

  useEffect(() => {
    if (ban.is_permanent || !ban.banned_until) return;
    const update = () => {
      const diff = Math.max(0, new Date(ban.banned_until!).getTime() - Date.now());
      const days = Math.floor(diff / (24 * 3600 * 1000));
      const hours = Math.floor((diff % (24 * 3600 * 1000)) / (3600 * 1000));
      const min = Math.floor((diff % (3600 * 1000)) / (60 * 1000));
      const sec = Math.floor((diff % (60 * 1000)) / 1000);
      setCountdown({ days, hours, min, sec });
    };
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, [ban.banned_until, ban.is_permanent]);

  const submitAppeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!appealText.trim()) return;
    const res = await fetch(apiUrl('/api/appeal'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ deviceId, appealText }),
    });
    if (res.ok) {
      setSubmitted(true);
      setBan((prev) => (prev ? { ...prev, appeal_status: 'pending', appeal_text: appealText } : prev));
    }
  };

  return (
    <div className="mx-auto w-full max-w-md rounded-3xl p-7 text-center ts-card">
      <h1 className="text-2xl font-extrabold tracking-tight">You can&apos;t chat right now</h1>

      <div
        className="mt-4 rounded-2xl px-4 py-3 text-sm font-bold"
        style={{
          backgroundColor: 'var(--danger-bg)',
          color: 'var(--danger)',
          border: '1px solid var(--danger-border)',
        }}
      >
        {ban.ban_reason || 'Community guidelines violation'}
      </div>

      {!ban.is_permanent && ban.banned_until ? (
        <>
          <div className="mt-5 grid grid-cols-4 gap-2">
            {[
              { label: 'DAYS', val: countdown.days },
              { label: 'HOURS', val: countdown.hours },
              { label: 'MIN', val: countdown.min },
              { label: 'SEC', val: countdown.sec },
            ].map((item) => (
              <div key={item.label} className="rounded-2xl py-3 ts-surface">
                <div className="text-xl font-extrabold">{String(item.val).padStart(2, '0')}</div>
                <div className="text-[10px] font-bold tracking-wider" style={{ color: 'var(--text-muted)' }}>
                  {item.label}
                </div>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs" style={{ color: 'var(--text-secondary)' }}>
            Chat opens again on <strong>{new Date(ban.banned_until).toLocaleString()}</strong>
          </p>
        </>
      ) : (
        <p className="mt-4 text-xs text-red-400 font-semibold">This is a permanent ban.</p>
      )}

      <div className="mt-5 rounded-2xl p-4 ts-surface">
        <div className="text-[10px] font-bold uppercase tracking-widest" style={{ color: 'var(--text-muted)' }}>
          YOUR BAN ID
        </div>
        <div className="mt-1 font-mono text-base font-extrabold tracking-wider">
          {ban.ban_id || 'B-0000-0000'}
        </div>
        <p className="mt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
          It is sent with your appeal automatically. No need to email us.
        </p>
      </div>

      {ban.appeal_reply && (
        <div className="mt-4 rounded-2xl p-3 text-xs ts-surface text-emerald-300">
          Moderator reply: {ban.appeal_reply}
        </div>
      )}

      {!submitted && !appealOpen && (
        <button
          type="button"
          onClick={() => setAppealOpen(true)}
          className="mt-5 w-full rounded-full py-3 text-sm font-extrabold ts-btn-primary cursor-pointer"
        >
          Think this is a mistake? Appeal here
        </button>
      )}

      {appealOpen && !submitted && (
        <form onSubmit={submitAppeal} className="mt-4 space-y-2.5 text-left">
          <textarea
            value={appealText}
            onChange={(e) => setAppealText(e.target.value)}
            placeholder="Explain why this ban was a mistake..."
            rows={3}
            className="w-full rounded-2xl border p-3 text-xs outline-none"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          />
          <button
            type="submit"
            className="w-full rounded-full py-2.5 text-xs font-extrabold ts-btn-primary cursor-pointer"
          >
            Send Appeal
          </button>
        </form>
      )}

      {submitted && (
        <div className="mt-4 rounded-2xl p-3 text-xs font-semibold text-emerald-400 ts-surface">
          Appeal submitted for review. Check back on this page for our reply.
        </div>
      )}

      <Link
        to="/terms"
        className="mt-3 inline-flex w-full items-center justify-center rounded-full py-3 text-xs font-bold ts-surface"
      >
        Read the community rules
      </Link>
    </div>
  );
};
