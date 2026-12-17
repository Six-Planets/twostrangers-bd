import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  Coffee,
  Coins,
  Heart,
  Lock,
  ShieldCheck,
  ShoppingBag,
  Users,
  Wallet,
  X,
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
}) => {
  const navigate = useNavigate();
  const {
    user,
    setNeedVerificationOpen,
    setFaceModalOpen,
    setWalletModalOpen,
    setFriendsModalOpen,
    setVerifiedModalOpen,
    setMeetModalOpen,
    setShopModalOpen,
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
        <div
          className="flex items-center justify-between pb-4 border-b"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2.5">
            <Logo size={32} />
            <div>
              <div className="text-sm font-extrabold tracking-tight">Two Strangers</div>
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {isVerified
                  ? user?.isTempVerified
                    ? 'Verified · Temp Session'
                    : `Verified ${user?.verifiedGender === 'female' ? 'Female' : 'Male'}`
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

          {/* Perk 1: Meet n Greet (Verified-only + Gender Specific + Custom Greeting + Paid Priority) */}
          <button
            type="button"
            onClick={() => {
              if (!isVerified) return requireVerification();
              onClose();
              setMeetModalOpen(true);
            }}
            className="flex w-full items-start gap-3 rounded-2xl p-3 text-left ts-surface transition hover:border-emerald-400/40 cursor-pointer"
          >
            <div
              className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <Coffee className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold">Meet n Greet</span>
                {isVerified ? (
                  <span className="text-[10px] font-bold" style={{ color: 'var(--accent)' }}>
                    {currentMode === 'meetngreet' ? 'Active' : 'Setup'}
                  </span>
                ) : (
                  <Lock className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
                )}
              </div>
              <p className="mt-0.5 text-[11px] leading-snug" style={{ color: 'var(--text-secondary)' }}>
                Verified-only gender-specific chat with custom greeting &amp; optional Paid Priority tokens.
              </p>
            </div>
          </button>

          {/* Perk 2: Matrimonial (Real পাত্র-পাত্রী CV & Biodata Matchmaking Portal) */}
          <button
            type="button"
            onClick={() => {
              if (!isVerified) return requireVerification();
              onClose();
              navigate('/matrimonial');
            }}
            className="flex w-full items-start gap-3 rounded-2xl p-3 text-left ts-surface transition hover:border-rose-400/40 cursor-pointer"
          >
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-rose-500/15 text-rose-400">
              <Heart className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold">Matrimonial</span>
                {isVerified ? (
                  <span className="text-[10px] font-bold text-rose-300">CV Portal</span>
                ) : (
                  <Lock className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
                )}
              </div>
              <p className="mt-0.5 text-[11px] leading-snug" style={{ color: 'var(--text-secondary)' }}>
                Build your CV/Biodata, browse opposite-gender match scores &amp; chat after mutual match.
              </p>
            </div>
          </button>

          {/* Perk 3: Verification Badge */}
          <button
            type="button"
            onClick={() => {
              if (!isVerified) return requireVerification();
              onClose();
              setVerifiedModalOpen(true);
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
                <span className="text-xs font-extrabold">Verification Badge</span>
                {isVerified ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Lock className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
                )}
              </div>
              <p className="mt-0.5 text-[11px] leading-snug" style={{ color: 'var(--text-secondary)' }}>
                Unlocked all features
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
                Enable Paid Queue in Meet n Greet to earn 70% of paid priority tokens via bKash/Nagad.
              </p>
            </div>
          </button>

          {/* Last Section in Menu: Shop (Buy Tokens) */}
          <div className="pt-2">
            <div
              className="mb-2 px-1 text-[11px] font-bold uppercase tracking-wider"
              style={{ color: 'var(--text-muted)' }}
            >
              Shop
            </div>
            <button
              type="button"
              onClick={() => {
                if (!isVerified) return requireVerification();
                onClose();
                setShopModalOpen(true);
              }}
              className="flex w-full items-start gap-3 rounded-2xl p-3 text-left ts-surface transition hover:border-amber-400/50 cursor-pointer"
            >
              <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-400/20 text-amber-300">
                <ShoppingBag className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold">Token Shop</span>
                  {isVerified ? (
                    <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-extrabold text-amber-300">
                      {user?.tokenBalance || 0} Tokens
                    </span>
                  ) : (
                    <Lock className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
                  )}
                </div>
                <p className="mt-0.5 text-[11px] leading-snug" style={{ color: 'var(--text-secondary)' }}>
                  Buy tokens via bKash, Nagad or Rocket for Paid Meet n Greet priority.
                </p>
              </div>
            </button>
          </div>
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
