import React from 'react';
import { Users, Sun, Moon } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const TopBar: React.FC = () => {
  const { theme, toggleTheme, friends, setFriendsModalOpen } = useApp();

  return (
    <header className="fixed top-0 right-0 z-40 flex items-center gap-2 px-4 py-3 sm:px-7 sm:py-5">
      <button
        type="button"
        onClick={() => setFriendsModalOpen(true)}
        aria-label="Your friends"
        title="Your friends"
        className="relative inline-flex h-10 w-10 items-center justify-center rounded-full transition hover:bg-white/10 cursor-pointer"
      >
        <Users className="h-5 w-5" style={{ color: 'var(--text-secondary)' }} />
        {friends.length > 0 && (
          <span
            className="absolute top-0.5 right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold"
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
        className="inline-flex h-10 w-10 items-center justify-center rounded-full transition hover:bg-white/10 cursor-pointer"
      >
        {theme === 'dark' ? (
          <Sun className="h-5 w-5" style={{ color: 'var(--text-secondary)' }} />
        ) : (
          <Moon className="h-5 w-5" style={{ color: 'var(--text-secondary)' }} />
        )}
      </button>
    </header>
  );
};
