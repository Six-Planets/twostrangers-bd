import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, History, Users, Sun, Moon, Wallet, Database } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const TopBar: React.FC = () => {
  const {
    theme,
    toggleTheme,
    user,
    friends,
    setVerifiedModalOpen,
    setWalletModalOpen,
    setFriendsModalOpen,
  } = useApp();

  const isVerifiedFemale = Boolean(user?.isVerified && user?.verifiedGender === 'female');

  return (
    <header className="fixed top-0 left-0 right-0 z-40 flex items-center justify-between px-4 py-3 sm:px-7 sm:py-4 pointer-events-none">
      <div className="pointer-events-auto flex items-center gap-2">
        <button
          type="button"
          onClick={() => setVerifiedModalOpen(true)}
          className="inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold ts-card transition hover:scale-[1.02] cursor-pointer"
          title="Verification & Verified Perks"
        >
          <ShieldCheck
            className="h-4 w-4"
            style={{ color: user?.isVerified ? 'var(--accent)' : 'var(--text-secondary)' }}
          />
          {user?.isVerified ? (
            <span className="flex items-center gap-1.5">
              <span>Verified</span>
              <span
                className="rounded-full px-1.5 py-0.5 text-[10px] font-bold uppercase"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  color: 'var(--accent)',
                }}
              >
                {user.verifiedGender === 'female' ? 'Female' : 'Male'}
              </span>
            </span>
          ) : (
            <span>Get Verified</span>
          )}
        </button>

        {isVerifiedFemale && (
          <button
            type="button"
            onClick={() => setWalletModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-300 shadow-sm transition hover:bg-emerald-500/25 cursor-pointer"
            title="Chat to Earn Wallet"
          >
            <Wallet className="h-3.5 w-3.5" />
            <span>৳{user?.walletBalanceBdt.toFixed(2)}</span>
          </button>
        )}
      </div>

      <div className="pointer-events-auto flex items-center gap-2">
        <Link
          to="/history"
          className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-semibold ts-card transition hover:opacity-85"
          title="Saved Chat History"
        >
          <History className="h-4 w-4" style={{ color: 'var(--text-secondary)' }} />
          <span className="hidden sm:inline">History</span>
        </Link>

        <Link
          to="/admin"
          className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-semibold ts-card transition hover:opacity-85"
          title="Database & Moderation Admin"
        >
          <Database className="h-4 w-4" style={{ color: 'var(--text-secondary)' }} />
          <span className="hidden md:inline">Admin</span>
        </Link>

        <button
          type="button"
          onClick={() => setFriendsModalOpen(true)}
          aria-label="Your friends"
          title="Your friends"
          className="relative inline-flex h-9 w-9 items-center justify-center rounded-full ts-card transition hover:opacity-85 cursor-pointer"
        >
          <Users className="h-4 w-4" style={{ color: 'var(--text-secondary)' }} />
          {friends.length > 0 && (
            <span
              className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
            >
              {friends.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          className="inline-flex h-9 w-9 items-center justify-center rounded-full ts-card transition hover:opacity-85 cursor-pointer"
        >
          {theme === 'dark' ? (
            <Sun className="h-4 w-4" style={{ color: 'var(--text-secondary)' }} />
          ) : (
            <Moon className="h-4 w-4" style={{ color: 'var(--text-secondary)' }} />
          )}
        </button>
      </div>
    </header>
  );
};
