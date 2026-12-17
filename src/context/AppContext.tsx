import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  getOrCreateDeviceId,
  getSavedTheme,
  saveTheme,
  getLocalFriendNames,
  saveLocalFriendName,
  removeLocalFriendName,
  playChime,
} from '../lib/device';
import { getSocket } from '../lib/socket';
import { apiUrl } from '../lib/api';
import type { BanStatus, FriendItem, ThemeMode, UserProfile } from '../types';

interface AppContextValue {
  deviceId: string;
  theme: ThemeMode;
  toggleTheme: () => void;
  user: UserProfile | null;
  setUser: React.Dispatch<React.SetStateAction<UserProfile | null>>;
  refreshUser: () => Promise<void>;
  ban: BanStatus | null;
  setBan: React.Dispatch<React.SetStateAction<BanStatus | null>>;
  onlineCount: number;
  friends: FriendItem[];
  refreshFriends: () => Promise<void>;
  renameFriend: (friendCode: string, name: string) => void;
  removeFriend: (friendCode: string) => Promise<void>;
  needVerificationOpen: boolean;
  setNeedVerificationOpen: (open: boolean) => void;
  verifiedModalOpen: boolean;
  setVerifiedModalOpen: (open: boolean) => void;
  faceModalOpen: boolean;
  setFaceModalOpen: (open: boolean) => void;
  walletModalOpen: boolean;
  setWalletModalOpen: (open: boolean) => void;
  trueLoveModalOpen: boolean;
  setTrueLoveModalOpen: (open: boolean) => void;
  friendsModalOpen: boolean;
  setFriendsModalOpen: (open: boolean) => void;
  meetModalOpen: boolean;
  setMeetModalOpen: (open: boolean) => void;
  meetModalTab: 'setup' | 'shop';
  setMeetModalTab: (tab: 'setup' | 'shop') => void;
  earnToast: { amountBdt: number; description: string } | null;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [deviceId] = useState<string>(() => getOrCreateDeviceId());
  const [theme, setTheme] = useState<ThemeMode>(() => getSavedTheme());
  const [user, setUser] = useState<UserProfile | null>(null);
  const [ban, setBan] = useState<BanStatus | null>(null);
  const [onlineCount, setOnlineCount] = useState<number>(25541);
  const [friends, setFriends] = useState<FriendItem[]>([]);
  const [needVerificationOpen, setNeedVerificationOpen] = useState(false);
  const [verifiedModalOpen, setVerifiedModalOpen] = useState(false);
  const [faceModalOpen, setFaceModalOpen] = useState(false);
  const [walletModalOpen, setWalletModalOpen] = useState(false);
  const [trueLoveModalOpen, setTrueLoveModalOpen] = useState(false);
  const [friendsModalOpen, setFriendsModalOpen] = useState(false);
  const [meetModalOpen, setMeetModalOpen] = useState(false);
  const [meetModalTab, setMeetModalTab] = useState<'setup' | 'shop'>('setup');
  const [earnToast, setEarnToast] = useState<{ amountBdt: number; description: string } | null>(null);

  useEffect(() => {
    const html = document.documentElement;
    if (theme === 'light') {
      html.classList.remove('dark');
      html.classList.add('light');
    } else {
      html.classList.remove('light');
      html.classList.add('dark');
    }
    saveTheme(theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const res = await fetch(apiUrl('/api/user/init'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deviceId, country: 'BD' }),
      });
      if (res.ok) {
        const data = await res.json();
        setUser(data.user);
        setBan(data.ban);
      }
    } catch {
      // ignore offline transient
    }
  }, [deviceId]);

  const refreshFriends = useCallback(async () => {
    try {
      const res = await fetch(apiUrl(`/api/friends/${encodeURIComponent(deviceId)}`));
      if (!res.ok) return;
      const data = await res.json();
      const names = getLocalFriendNames();
      setFriends((prev) => {
        const onlineMap = new Map(prev.map((f) => [f.friendCode, f.online]));
        return (data.friends || []).map((f: { friend_code: string; created_at: string; last_chatted_at?: string }) => ({
          friendCode: f.friend_code,
          name: names[f.friend_code] || `Stranger ${f.friend_code.slice(-4)}`,
          online: onlineMap.get(f.friend_code) ?? false,
          createdAt: f.created_at,
          lastChattedAt: f.last_chatted_at,
        }));
      });
    } catch {
      // ignore
    }
  }, [deviceId]);

  const renameFriend = useCallback((friendCode: string, name: string) => {
    saveLocalFriendName(friendCode, name);
    setFriends((prev) => prev.map((f) => (f.friendCode === friendCode ? { ...f, name } : f)));
  }, []);

  const removeFriend = useCallback(
    async (friendCode: string) => {
      await fetch(apiUrl(`/api/friends/${encodeURIComponent(deviceId)}/${encodeURIComponent(friendCode)}`), {
        method: 'DELETE',
      });
      removeLocalFriendName(friendCode);
      setFriends((prev) => prev.filter((f) => f.friendCode !== friendCode));
    },
    [deviceId]
  );

  useEffect(() => {
    refreshUser();
    refreshFriends();

    const socket = getSocket();
    const doRegister = () => {
      socket.emit('register', { deviceId, country: 'BD' });
    };

    if (socket.connected) doRegister();
    socket.on('connect', doRegister);

    socket.on('registered', (payload) => {
      if (payload?.user) setUser(payload.user);
      if (payload?.ban) setBan(payload.ban);
      if (Array.isArray(payload?.onlineFriends)) {
        const onlineSet = new Set(payload.onlineFriends);
        setFriends((prev) => prev.map((f) => ({ ...f, online: onlineSet.has(f.friendCode) })));
      }
    });

    socket.on('stats:online', (payload) => {
      if (payload?.displayOnline) setOnlineCount(payload.displayOnline);
    });

    socket.on('friend:presence', ({ friendCode, online }) => {
      setFriends((prev) => prev.map((f) => (f.friendCode === friendCode ? { ...f, online } : f)));
    });

    socket.on('moderation:banned', (b) => {
      setBan(b);
    });

    socket.on('verification:required', () => {
      setNeedVerificationOpen(true);
    });

    socket.on('verification:reset', (payload) => {
      if (payload?.user) {
        setUser(payload.user);
      } else {
        refreshUser();
      }
    });

    socket.on('tokens:updated', (payload) => {
      if (typeof payload?.tokenBalance === 'number') {
        setUser((prev) => (prev ? { ...prev, tokenBalance: payload.tokenBalance } : prev));
      }
    });

    socket.on('tokens:insufficient', () => {
      setMeetModalTab('shop');
      setMeetModalOpen(true);
    });

    socket.on('earnings:credited', (reward) => {
      if (!reward) return;
      setUser((prev) =>
        prev
          ? {
              ...prev,
              walletBalanceBdt: reward.walletBalanceBdt,
              totalEarnedBdt: reward.totalEarnedBdt,
            }
          : prev
      );
      playChime('earn');
      setEarnToast({ amountBdt: reward.amountBdt, description: reward.description });
      setTimeout(() => setEarnToast(null), 3200);
    });

    return () => {
      socket.off('connect', doRegister);
      socket.off('registered');
      socket.off('stats:online');
      socket.off('friend:presence');
      socket.off('moderation:banned');
      socket.off('verification:required');
      socket.off('verification:reset');
      socket.off('tokens:updated');
      socket.off('tokens:insufficient');
      socket.off('earnings:credited');
    };
  }, [deviceId, refreshUser, refreshFriends]);

  // Reset temporary universal token (1010) verification when browser tab/session closes
  useEffect(() => {
    if (!user?.isTempVerified) return;
    const handleUnload = () => {
      try {
        const blob = new Blob([JSON.stringify({ deviceId })], { type: 'application/json' });
        navigator.sendBeacon(apiUrl('/api/verification/reset-temp'), blob);
      } catch {
        // ignore
      }
    };
    window.addEventListener('beforeunload', handleUnload);
    window.addEventListener('pagehide', handleUnload);
    return () => {
      window.removeEventListener('beforeunload', handleUnload);
      window.removeEventListener('pagehide', handleUnload);
    };
  }, [deviceId, user?.isTempVerified]);

  return (
    <AppContext.Provider
      value={{
        deviceId,
        theme,
        toggleTheme,
        user,
        setUser,
        refreshUser,
        ban,
        setBan,
        onlineCount,
        friends,
        refreshFriends,
        renameFriend,
        removeFriend,
        needVerificationOpen,
        setNeedVerificationOpen,
        verifiedModalOpen,
        setVerifiedModalOpen,
        faceModalOpen,
        setFaceModalOpen,
        walletModalOpen,
        setWalletModalOpen,
        trueLoveModalOpen,
        setTrueLoveModalOpen,
        friendsModalOpen,
        setFriendsModalOpen,
        meetModalOpen,
        setMeetModalOpen,
        meetModalTab,
        setMeetModalTab,
        earnToast,
      }}
    >
      {children}
      {earnToast && (
        <div className="fixed bottom-5 right-5 z-[100] flex items-center gap-2.5 rounded-2xl border border-emerald-400/40 bg-emerald-950 px-4 py-3 text-sm font-semibold text-emerald-100 shadow-2xl">
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500 text-xs font-bold text-emerald-950">
            ৳
          </span>
          <div>
            <div className="text-emerald-300">+৳{earnToast.amountBdt.toFixed(2)} Earned!</div>
            <div className="text-xs font-normal text-emerald-200/80">{earnToast.description}</div>
          </div>
        </div>
      )}
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
