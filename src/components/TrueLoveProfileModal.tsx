import React, { useEffect, useState } from 'react';
import { Heart, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiUrl } from '../lib/api';

const INTEREST_OPTIONS = [
  'Coffee',
  'Music',
  'Travel',
  'Movies',
  'Books',
  'Cricket',
  'Photography',
  'Foodie',
  'Gaming',
  'Tech',
  'Art',
  'Fitness',
];

const INTENTS = ['Serious Relationship', 'Dating & Vibe', 'Meaningful Friendship'];

export const TrueLoveProfileModal: React.FC = () => {
  const { trueLoveModalOpen, setTrueLoveModalOpen, user, setUser, deviceId } = useApp();
  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [interests, setInterests] = useState<string[]>([]);
  const [intent, setIntent] = useState('Serious Relationship');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (trueLoveModalOpen && user) {
      setDisplayName(user.displayName || '');
      setBio(user.trueloveBio || '');
      setInterests(user.trueloveInterests || []);
      setIntent(user.trueloveIntent || 'Serious Relationship');
    }
  }, [trueLoveModalOpen, user]);

  if (!trueLoveModalOpen) return null;

  const toggleInterest = (item: string) => {
    setInterests((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : prev.length < 6 ? [...prev, item] : prev
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch(apiUrl(`/api/user/${encodeURIComponent(deviceId)}/truelove`), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ displayName, bio, interests, intent }),
      });
      if (res.ok) {
        const data = await res.json();
        setUser(data.user);
        setTrueLoveModalOpen(false);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      onClick={() => setTrueLoveModalOpen(false)}
    >
      <form
        onSubmit={handleSave}
        className="w-full max-w-md rounded-3xl p-6 ts-card space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Heart className="h-5 w-5 text-rose-400" />
            <h2 className="text-lg font-extrabold">TrueLove Dating Profile</h2>
          </div>
          <button
            type="button"
            onClick={() => setTrueLoveModalOpen(false)}
            className="rounded-full p-1.5 hover:bg-white/10 cursor-pointer"
          >
            <X className="h-5 w-5" style={{ color: 'var(--text-muted)' }} />
          </button>
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
            Nickname / Display Name
          </label>
          <input
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="e.g. Rafi or Nadia"
            maxLength={32}
            className="w-full rounded-xl border px-3 py-2.5 text-sm outline-none"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
            Short Bio
          </label>
          <textarea
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="Tell your verified match a little about yourself..."
            rows={2}
            maxLength={240}
            className="w-full rounded-xl border px-3 py-2 text-sm outline-none resize-none"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
            Looking For
          </label>
          <div className="flex flex-wrap gap-1.5">
            {INTENTS.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setIntent(item)}
                className={`rounded-full px-3 py-1 text-xs font-semibold border cursor-pointer ${
                  intent === item
                    ? 'border-rose-400 bg-rose-500/15 text-rose-300'
                    : 'border-white/10'
                }`}
              >
                {item}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
            Interests (pick up to 6)
          </label>
          <div className="flex flex-wrap gap-1.5">
            {INTEREST_OPTIONS.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => toggleInterest(tag)}
                className={`rounded-full px-2.5 py-1 text-xs font-semibold border cursor-pointer ${
                  interests.includes(tag)
                    ? 'border-emerald-400 bg-emerald-500/15 text-emerald-300'
                    : 'border-white/10'
                }`}
              >
                {tag}
              </button>
            ))}
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full rounded-2xl py-3 text-sm font-extrabold ts-btn-primary cursor-pointer"
        >
          {saving ? 'Saving...' : 'Save TrueLove Profile'}
        </button>
      </form>
    </div>
  );
};
