import React from 'react';
import {
  ShieldCheck,
  Heart,
  Sparkles,
  PhoneCall,
  History,
  Coins,
  X,
  CheckCircle2,
  Camera,
  Wallet,
} from 'lucide-react';
import { useApp } from '../context/AppContext';

export const VerifiedPerksModal: React.FC = () => {
  const {
    verifiedModalOpen,
    setVerifiedModalOpen,
    setFaceModalOpen,
    setWalletModalOpen,
    setTrueLoveModalOpen,
    user,
  } = useApp();

  if (!verifiedModalOpen) return null;

  const isVerified = Boolean(user?.isVerified);
  const isVerifiedFemale = Boolean(isVerified && user?.verifiedGender === 'female');

  const corePerks = [
    {
      icon: Heart,
      title: 'Unlock TrueLove Mode',
      desc: 'Access the verified-only dating mode with profile cards, compatibility scores, icebreakers, and opposite verified gender search filters.',
    },
    {
      icon: Sparkles,
      title: 'Verified Blue/Emerald Badge & Priority Matching',
      desc: 'Stand out with a trusted Verified badge in every chat and get matched faster in verified priority queues.',
    },
    {
      icon: PhoneCall,
      title: 'HD Voice & Video Calls + Voice Messages',
      desc: 'Unlock crisp peer-to-peer WebRTC voice/video calling and instant voice messages with verified partners.',
    },
    {
      icon: History,
      title: 'Saved Chat History & Faster Friend Unlock',
      desc: 'Browse your full saved conversation logs, replay voice notes, and unlock Stay-in-Touch friends seamlessly.',
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      onClick={() => setVerifiedModalOpen(false)}
    >
      <div
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl p-6 ts-card"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-3">
            <div
              className="flex h-11 w-11 items-center justify-center rounded-2xl"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold tracking-tight">
                {isVerified ? 'Verified Status Active' : 'Get Face Verified'}
              </h2>
              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                {isVerified
                  ? `Verified ${user?.verifiedGender === 'female' ? 'Female' : 'Male'} · Est. Age ${user?.estimatedAge || '18+'}`
                  : 'Tinder-style live biometric face scan & gender detection'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setVerifiedModalOpen(false)}
            className="rounded-full p-1.5 hover:bg-white/10 cursor-pointer"
          >
            <X className="h-5 w-5" style={{ color: 'var(--text-muted)' }} />
          </button>
        </div>

        {/* Verified Status Badge Summary */}
        {isVerified && (
          <div
            className="mb-4 flex items-center justify-between rounded-2xl p-3.5"
            style={{ backgroundColor: 'var(--accent-soft)', border: '1px solid var(--border-strong)' }}
          >
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-5 w-5" style={{ color: 'var(--accent)' }} />
              <div className="text-xs">
                <div className="font-bold">
                  Identity Verified ({user?.verifiedGender === 'female' ? 'Female' : 'Male'})
                </div>
                <div style={{ color: 'var(--text-secondary)' }}>
                  Confidence: {Math.round((user?.verificationConfidence || 0.94) * 100)}% · TrueLove Unlocked
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setVerifiedModalOpen(false);
                setTrueLoveModalOpen(true);
              }}
              className="rounded-xl px-3 py-1.5 text-xs font-bold ts-btn-primary cursor-pointer"
            >
              TrueLove Profile
            </button>
          </div>
        )}

        {/* Verified Status Perks Section */}
        <div className="mb-2 text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
          Verified Status Perks
        </div>

        <div className="space-y-2.5">
          {corePerks.map((perk) => {
            const Icon = perk.icon;
            return (
              <div key={perk.title} className="flex items-start gap-3 rounded-2xl p-3.5 ts-surface">
                <div
                  className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl"
                  style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-sm font-bold">{perk.title}</div>
                  <p className="mt-0.5 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    {perk.desc}
                  </p>
                </div>
              </div>
            );
          })}

          {/* Bottom Perk: Female Verified Users Exclusive "Chat to Earn" */}
          <div className="rounded-2xl border border-amber-400/35 bg-gradient-to-br from-amber-500/12 via-emerald-500/10 to-transparent p-4">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-400/20 text-amber-300">
                <Coins className="h-5 w-5" />
              </div>
              <div className="flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-extrabold">Chat to Earn</span>
                  <span className="rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-300">
                    For Female Verified Users
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  Exclusive reward perk for Female Verified Users: earn real BDT rewards automatically
                  for every active chat message (৳0.75), voice note (৳3.00), voice call (৳5/min),
                  video call (৳10/min), and TrueLove match bonus (৳10). Withdraw via bKash or Nagad!
                </p>

                {isVerifiedFemale && (
                  <button
                    type="button"
                    onClick={() => {
                      setVerifiedModalOpen(false);
                      setWalletModalOpen(true);
                    }}
                    className="mt-3 inline-flex items-center gap-2 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-extrabold text-amber-950 transition hover:bg-amber-300 cursor-pointer"
                  >
                    <Wallet className="h-3.5 w-3.5" />
                    Open Chat-to-Earn Wallet (৳{user?.walletBalanceBdt.toFixed(2)})
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Action CTA */}
        <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            onClick={() => {
              setVerifiedModalOpen(false);
              setFaceModalOpen(true);
            }}
            className="flex-1 inline-flex items-center justify-center gap-2 rounded-2xl py-3 text-sm font-extrabold ts-btn-primary cursor-pointer"
          >
            <Camera className="h-4 w-4" />
            {isVerified ? 'Re-Verify Face Scan' : 'Start Face Verification'}
          </button>
          <button
            type="button"
            onClick={() => setVerifiedModalOpen(false)}
            className="rounded-2xl px-5 py-3 text-sm font-bold ts-surface transition hover:opacity-85 cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
