import React, { useEffect, useState } from 'react';
import {
  Coffee,
  Coins,
  Loader2,
  MessageSquare,
  Phone,
  ShieldCheck,
  Sparkles,
  Video,
  Wallet,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiUrl } from '../lib/api';
import type { GenderFilter, MeetNGreetLaunchOptions } from '../types';

interface MeetNGreetModalProps {
  onStartMeetNGreet: (opts: MeetNGreetLaunchOptions) => void;
}

export const MeetNGreetModal: React.FC<MeetNGreetModalProps> = ({ onStartMeetNGreet }) => {
  const {
    deviceId,
    user,
    setUser,
    meetModalOpen,
    setMeetModalOpen,
    setShopModalOpen,
    setWalletModalOpen,
  } = useApp();

  const isFemale = user?.verifiedGender === 'female';
  const defaultGender: GenderFilter = isFemale ? 'male' : 'female';

  const [genderFilter, setGenderFilter] = useState<GenderFilter>(defaultGender);
  const [greeting, setGreeting] = useState(user?.meetGreeting || '');
  const [paidPriority, setPaidPriority] = useState(false);
  const [paidTier, setPaidTier] = useState<'text' | 'voice' | 'video'>('text');
  const [earnerOptIn, setEarnerOptIn] = useState(Boolean(user?.paidEarnEnabled));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!meetModalOpen) return;
    setError(null);
    setGreeting(user?.meetGreeting || '');
    setEarnerOptIn(Boolean(user?.paidEarnEnabled));
    setGenderFilter(user?.verifiedGender === 'female' ? 'male' : 'female');
  }, [meetModalOpen, user?.meetGreeting, user?.paidEarnEnabled, user?.verifiedGender]);

  if (!meetModalOpen) return null;

  const tokenBalance = Number(user?.tokenBalance || 0);
  const minTokensNeeded = paidTier === 'video' ? 25 : paidTier === 'voice' ? 15 : 10;

  const handleSaveAndStart = async () => {
    setError(null);
    if (!isFemale && paidPriority && tokenBalance < minTokensNeeded) {
      setMeetModalOpen(false);
      setShopModalOpen(true);
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(apiUrl('/api/meetngreet/settings'), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceId,
          meetGreeting: greeting,
          paidEarnEnabled: isFemale ? earnerOptIn : false,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.user) setUser(data.user);
      }
      setMeetModalOpen(false);
      onStartMeetNGreet({
        genderFilter,
        greeting: greeting.trim(),
        paidPriority: !isFemale && paidPriority,
        paidTier,
        earnerOptIn: isFemale && earnerOptIn,
      });
    } catch {
      setError('Could not save settings. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center bg-black/75 p-3 sm:p-4"
      onClick={() => setMeetModalOpen(false)}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-md max-h-[92dvh] overflow-y-auto rounded-3xl p-5 sm:p-6 ts-card"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <Coffee className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold tracking-tight leading-tight">
                Meet n Greet
              </h2>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Verified-to-Verified · Gender Specific
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setMeetModalOpen(false)}
            aria-label="Close"
            className="rounded-full p-1.5 hover:bg-white/10 cursor-pointer"
          >
            <X className="h-5 w-5" style={{ color: 'var(--text-muted)' }} />
          </button>
        </div>

        {error && (
          <div
            className="mb-3 rounded-xl px-3 py-2 text-xs font-semibold"
            style={{
              backgroundColor: 'var(--danger-bg)',
              color: 'var(--danger)',
              border: '1px solid var(--danger-border)',
            }}
          >
            {error}
          </div>
        )}

        <div className="space-y-4">
          {/* Verified-only notice */}
          <div className="flex items-center gap-2 rounded-2xl px-3 py-2.5 text-[11px] ts-surface">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
            <span style={{ color: 'var(--text-secondary)' }}>
              Only <strong>Verified</strong> users match with <strong>Verified</strong> users here.
            </span>
          </div>

          {/* 1. Specific Gender Selection */}
          <div>
            <label
              className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider"
              style={{ color: 'var(--text-muted)' }}
            >
              1. Choose Specific Gender to Match
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'female', label: 'Female' },
                  { id: 'male', label: 'Male' },
                  { id: 'all', label: 'Any Verified' },
                ] as const
              ).map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setGenderFilter(g.id)}
                  className="rounded-xl py-2.5 text-xs font-extrabold transition cursor-pointer"
                  style={{
                    backgroundColor:
                      genderFilter === g.id ? 'var(--accent-soft)' : 'var(--bg-surface)',
                    border:
                      genderFilter === g.id
                        ? '1.5px solid var(--accent)'
                        : '1px solid var(--border-subtle)',
                    color: genderFilter === g.id ? 'var(--accent)' : 'var(--text-primary)',
                  }}
                >
                  {g.label}
                </button>
              ))}
            </div>
          </div>

          {/* 2. Custom Greeting Opener */}
          <div>
            <label
              className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider"
              style={{ color: 'var(--text-muted)' }}
            >
              2. Opening Greeting Message (Auto-Sent on Match)
            </label>
            <input
              type="text"
              value={greeting}
              onChange={(e) => setGreeting(e.target.value)}
              maxLength={180}
              placeholder="e.g. Assalamu Alaikum! Tea or coffee person?"
              className="w-full rounded-xl px-3.5 py-2.5 text-sm outline-none ts-surface"
            />
          </div>

          {/* 3A. FEMALE VERIFIED USERS: Free Mode vs Paid Chat-to-Earn Queue */}
          {isFemale ? (
            <div className="rounded-2xl border border-amber-400/35 bg-gradient-to-br from-amber-500/12 via-emerald-500/10 to-transparent p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <Coins className="h-4 w-4 shrink-0 text-amber-300" />
                  <span className="text-xs font-extrabold">Paid Chat-to-Earn Mode</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={earnerOptIn}
                  aria-label="Toggle Paid Chat-to-Earn Mode"
                  onClick={() => setEarnerOptIn((v) => !v)}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-200 cursor-pointer ${
                    earnerOptIn ? 'bg-emerald-500' : 'bg-white/20'
                  }`}
                >
                  <span
                    className={`pointer-events-none block h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200 ${
                      earnerOptIn ? 'translate-x-[22px]' : 'translate-x-[2px]'
                    }`}
                  />
                </button>
              </div>
              <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                {earnerOptIn
                  ? 'ON: You will match with Paid Priority Male users and earn 70% of tokens they spend (৳7/text match, ৳3.50/voice-media, ৳10.50/min voice call, ৳17.50/min video call).'
                  : 'OFF: Normal Free Meet n Greet chat with verified users (no paid earnings on free chats). Turn ON to earn real BDT from Paid Priority users!'}
              </p>
              <button
                type="button"
                onClick={() => {
                  setMeetModalOpen(false);
                  setWalletModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-300 hover:underline cursor-pointer"
              >
                <Wallet className="h-3.5 w-3.5" />
                Earnings Wallet: ৳{user?.walletBalanceBdt.toFixed(2)} (Withdraw via bKash/Nagad)
              </button>
            </div>
          ) : (
            /* 3B. MALE VERIFIED USERS: Free vs Paid Priority Token Boost */
            <div className="rounded-2xl p-4 ts-surface space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <Sparkles className="h-4 w-4 shrink-0 text-amber-300" />
                  <span className="text-xs font-extrabold">Paid Priority Matching (Tokens)</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={paidPriority}
                  aria-label="Toggle Paid Priority Matching"
                  onClick={() => setPaidPriority((v) => !v)}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-200 cursor-pointer ${
                    paidPriority ? 'bg-amber-400' : 'bg-white/20'
                  }`}
                >
                  <span
                    className={`pointer-events-none block h-5 w-5 rounded-full shadow-sm transition-transform duration-200 ${
                      paidPriority
                        ? 'translate-x-[22px] bg-neutral-950'
                        : 'translate-x-[2px] bg-white'
                    }`}
                  />
                </button>
              </div>

              <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                {paidPriority
                  ? `Balance: ${tokenBalance} Tokens. Priority queue connects you with Verified Female Chat-to-Earn users. Need more? Visit Shop in the menu.`
                  : 'Normal Meet n Greet is free. If no free female users are available, turn ON Paid Priority with Tokens.'}
              </p>

              {paidPriority && (
                <div className="grid grid-cols-3 gap-1.5 pt-1">
                  {(
                    [
                      { id: 'text', label: 'Text', rate: '10 Tk', icon: MessageSquare },
                      { id: 'voice', label: 'Voice', rate: '15/min', icon: Phone },
                      { id: 'video', label: 'Video', rate: '25/min', icon: Video },
                    ] as const
                  ).map((t) => {
                    const Icon = t.icon;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setPaidTier(t.id)}
                        className="flex flex-col items-center rounded-xl p-2 text-center cursor-pointer transition"
                        style={{
                          backgroundColor:
                            paidTier === t.id ? 'rgba(251, 191, 36, 0.18)' : 'var(--bg-surface-2)',
                          border:
                            paidTier === t.id
                              ? '1.5px solid #fbbf24'
                              : '1px solid var(--border-subtle)',
                        }}
                      >
                        <Icon className="h-3.5 w-3.5 text-amber-300 mb-0.5" />
                        <span className="text-[11px] font-extrabold">{t.label}</span>
                        <span className="text-[10px] text-amber-200">{t.rate}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={handleSaveAndStart}
            disabled={saving}
            className="w-full inline-flex items-center justify-center gap-2 rounded-full py-3 text-sm font-extrabold ts-btn-primary cursor-pointer"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {isFemale && earnerOptIn
              ? 'Start Paid Chat-to-Earn Queue'
              : !isFemale && paidPriority
                ? tokenBalance < minTokensNeeded
                  ? `Need ${minTokensNeeded} Tokens · Open Shop`
                  : `Start Paid Priority (${minTokensNeeded} Tokens)`
                : 'Start Meet n Greet'}
          </button>
        </div>
      </div>
    </div>
  );
};
