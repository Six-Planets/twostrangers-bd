import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Coins,
  Heart,
  History,
  Lock,
  ShieldCheck,
  Sparkles,
  Users,
  Wallet,
  X,
  CheckCircle2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Logo } from './Logo';
import type { ChatMode, GenderFilter } from '../types';

interface ChatMenuSidebarProps {
  open: boolean;
  onClose: () => void;
  currentMode: ChatMode;
  genderFilter: GenderFilter;
  onSwitchMode: (mode: ChatMode, filter: GenderFilter) => void;
}

export const ChatMenuSidebar: React.FC<ChatMenuSidebarProps> = ({
  open,
  onClose,
  currentMode,
  genderFilter,
  onSwitchMode,
}) => {
  const navigate = useNavigate();
  const {
    user,
    setNeedVerificationOpen,
    setFaceModalOpen,
    setTrueLoveModalOpen,
    setWalletModalOpen,
    setFriendsModalOpen,
    setVerifiedModalOpen,
  } = useApp();

  const isVerified = Boolean(user?.isVerified);
  const isVerifiedFemale = Boolean(isVerified && user?.verifiedGender === 'female');

  const requireVerification = () => {
    setNeedVerificationOpen(true);
  };

  return (
    <>
      {/* Backdrop */}
      <div
        onClick={onClose}
        className={`fixed inset-0 z-50 bg-black/60 transition-opacity duration-200 ${
          open ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      />

      {/* Slide-out Sidebar (ONLY opens when Menu button is pressed) */}
      <aside
        aria-label="Chat Perks Menu"
        className={`fixed top-0 left-0 bottom-0 z-[55] flex w-72 sm:w-80 flex-col border-r p-5 transition-transform duration-200 ease-out will-change-transform ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
        style={{
          backgroundColor: 'var(--bg-card)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="flex items-center justify-between pb-4 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="flex items-center gap-2.5">
            <Logo size={32} />
            <div>
              <div className="text-sm font-extrabold tracking-tight">Two Strangers</div>
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {isVerified
                  ? `Verified ${user?.verifiedGender === 'female' ? 'Female' : 'Male'}`
                  : 'Unverified Guest'}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sidebar"
            className="rounded-full p-1.5 hover:bg-white/10 cursor-pointer"
          >
            <X className="h-4 w-4" style={{ color: 'var(--text-muted)' }} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto py-4 space-y-2.5">
          <div
            className="px-1 text-[11px] font-bold uppercase tracking-wider"
            style={{ color: 'var(--text-muted)' }}
          >
            Verified Perks
          </div>

          {/* Perk 1: TrueLove Mode */}
          <button
            type="button"
            onClick={() => {
              if (!isVerified) return requireVerification();
              onSwitchMode(currentMode === 'truelove' ? 'random' : 'truelove', genderFilter);
              onClose();
            }}
            className="flex w-full items-start gap-3 rounded-2xl p-3 text-left ts-surface transition hover:border-rose-400/40 cursor-pointer"
          >
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-rose-500/15 text-rose-400">
              <Heart className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold">TrueLove Mode</span>
                {isVerified ? (
                  <span className="text-[10px] font-bold text-rose-300">
                    {currentMode === 'truelove' ? 'Active' : 'Switch'}
                  </span>
                ) : (
                  <Lock className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
                )}
              </div>
              <p className="mt-0.5 text-[11px] leading-snug" style={{ color: 'var(--text-secondary)' }}>
                Dating mode with compatibility scores &amp; opposite verified gender search.
              </p>
            </div>
          </button>

          {/* Perk 2: Opposite Verified Gender Filter */}
          <button
            type="button"
            onClick={() => {
              if (!isVerified) return requireVerification();
              const nextFilter: GenderFilter = genderFilter === 'opposite' ? 'all' : 'opposite';
              onSwitchMode('truelove', nextFilter);
              onClose();
            }}
            className="flex w-full items-start gap-3 rounded-2xl p-3 text-left ts-surface transition hover:opacity-90 cursor-pointer"
          >
            <div
              className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <Sparkles className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold">Opposite Gender Search</span>
                {isVerified ? (
                  <span className="text-[10px] font-bold" style={{ color: 'var(--accent)' }}>
                    {genderFilter === 'opposite' ? 'Opposite Only' : 'All'}
                  </span>
                ) : (
                  <Lock className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
                )}
              </div>
              <p className="mt-0.5 text-[11px] leading-snug" style={{ color: 'var(--text-secondary)' }}>
                Limit TrueLove searches toward opposite verified genders.
              </p>
            </div>
          </button>

          {/* Perk 3: Verified Status & Profile */}
          <button
            type="button"
            onClick={() => {
              if (!isVerified) return requireVerification();
              onClose();
              setTrueLoveModalOpen(true);
            }}
            className="flex w-full items-start gap-3 rounded-2xl p-3 text-left ts-surface transition hover:opacity-90 cursor-pointer"
          >
            <div
              className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <ShieldCheck className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold">Verified Badge &amp; Profile</span>
                {isVerified ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Lock className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
                )}
              </div>
              <p className="mt-0.5 text-[11px] leading-snug" style={{ color: 'var(--text-secondary)' }}>
                Priority verified queue &amp; custom TrueLove dating card.
              </p>
            </div>
          </button>

          {/* Perk 4: Saved Chat History */}
          <button
            type="button"
            onClick={() => {
              if (!isVerified) return requireVerification();
              onClose();
              navigate('/history');
            }}
            className="flex w-full items-start gap-3 rounded-2xl p-3 text-left ts-surface transition hover:opacity-90 cursor-pointer"
          >
            <div
              className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <History className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold">Saved Chat History</span>
                {!isVerified && (
                  <Lock className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
                )}
              </div>
              <p className="mt-0.5 text-[11px] leading-snug" style={{ color: 'var(--text-secondary)' }}>
                Replay saved text chats, voice messages &amp; call logs.
              </p>
            </div>
          </button>

          {/* Friends Quick Access */}
          <button
            type="button"
            onClick={() => {
              onClose();
              setFriendsModalOpen(true);
            }}
            className="flex w-full items-center gap-3 rounded-2xl p-3 text-left ts-surface transition hover:opacity-90 cursor-pointer"
          >
            <div
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <Users className="h-4 w-4" />
            </div>
            <div className="text-xs font-extrabold">Your Friends</div>
          </button>

          {/* Bottom Perk: For Female Verified Users - Chat to Earn */}
          <button
            type="button"
            onClick={() => {
              if (!isVerified) return requireVerification();
              if (isVerifiedFemale) {
                onClose();
                setWalletModalOpen(true);
              } else {
                onClose();
                setVerifiedModalOpen(true);
              }
            }}
            className="flex w-full items-start gap-3 rounded-2xl border border-amber-400/35 bg-gradient-to-br from-amber-500/12 via-emerald-500/10 to-transparent p-3.5 text-left transition hover:border-amber-400/60 cursor-pointer"
          >
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-400/20 text-amber-300">
              {isVerifiedFemale ? <Wallet className="h-4 w-4" /> : <Coins className="h-4 w-4" />}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold">Chat to Earn</span>
                {!isVerified ? (
                  <Lock className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                ) : isVerifiedFemale ? (
                  <span className="text-[11px] font-extrabold text-emerald-300">
                    ৳{user?.walletBalanceBdt.toFixed(2)}
                  </span>
                ) : null}
              </div>
              <div className="mt-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                For Female Verified Users
              </div>
              <p className="mt-1 text-[11px] leading-snug" style={{ color: 'var(--text-secondary)' }}>
                Earn BDT rewards on active chats, voice notes &amp; calls. Withdraw via bKash/Nagad.
              </p>
            </div>
          </button>
        </div>

        <div className="pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
          <button
            type="button"
            onClick={() => {
              onClose();
              if (isVerified) {
                setVerifiedModalOpen(true);
              } else {
                setFaceModalOpen(true);
              }
            }}
            className="w-full rounded-full py-2.5 text-xs font-extrabold ts-btn-primary cursor-pointer"
          >
            {isVerified ? 'View Verified Perks' : 'Verify Account Now'}
          </button>
        </div>
      </aside>
    </>
  );
};
