import React, { useState } from 'react';
import { MessageCircle, Pencil, Trash2, Check, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getSocket } from '../lib/socket';

export const FriendsModal: React.FC = () => {
  const { friendsModalOpen, setFriendsModalOpen, friends, renameFriend, removeFriend } = useApp();
  const [editingCode, setEditingCode] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [inviteStatus, setInviteStatus] = useState<string | null>(null);

  if (!friendsModalOpen) return null;

  const handleInvite = (friendCode: string) => {
    const socket = getSocket();
    socket.emit('friend:invite', { friendCode });
    setInviteStatus(`Invite sent (${friendCode})...`);
    setTimeout(() => {
      setInviteStatus(null);
      setFriendsModalOpen(false);
    }, 1000);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
      onClick={() => setFriendsModalOpen(false)}
    >
      <div
        className="w-full max-w-md rounded-3xl p-6 ts-card"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-white/15" />

        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-extrabold tracking-tight">Your friends</h2>
          <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
            {friends.length} {friends.length === 1 ? 'friend' : 'friends'}
          </span>
        </div>

        {inviteStatus && (
          <div
            className="mb-3 rounded-xl px-3 py-2 text-xs font-semibold"
            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            {inviteStatus}
          </div>
        )}

        {friends.length === 0 ? (
          <div className="py-5 text-center space-y-3">
            <div className="text-sm font-bold">No friends yet.</div>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              Start a chat. When you and the stranger have both sent 10 messages, you can ask to stay
              in touch. If they say yes too, they show up here and you can chat again later.
            </p>
            <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              Strangers you both chose to keep. Your friends are saved in this browser and synced
              with your device ID. Names you give them stay on this device.
            </p>
          </div>
        ) : (
          <div className="max-h-72 space-y-2.5 overflow-y-auto pr-1">
            {friends.map((friend) => (
              <div
                key={friend.friendCode}
                className="flex items-center justify-between rounded-2xl p-3 ts-surface"
              >
                <div className="min-w-0 flex-1 pr-2">
                  {editingCode === friend.friendCode ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        value={draftName}
                        onChange={(e) => setDraftName(e.target.value)}
                        className="w-full rounded-lg border px-2 py-1 text-xs outline-none"
                        style={{
                          backgroundColor: 'var(--bg-card)',
                          borderColor: 'var(--border-strong)',
                          color: 'var(--text-primary)',
                        }}
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (draftName.trim()) renameFriend(friend.friendCode, draftName.trim());
                          setEditingCode(null);
                        }}
                        className="p-1 text-emerald-400 cursor-pointer"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingCode(null)}
                        className="p-1 text-neutral-400 cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center gap-2">
                        <span
                          className={`h-2 w-2 rounded-full ${
                            friend.online ? 'bg-emerald-400' : 'bg-neutral-500'
                          }`}
                        />
                        <span className="truncate text-sm font-bold">{friend.name}</span>
                      </div>
                      <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {friend.online ? 'Online now' : 'Offline'} · {friend.friendCode}
                      </div>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleInvite(friend.friendCode)}
                    className="inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-bold ts-btn-primary cursor-pointer"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    Chat
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCode(friend.friendCode);
                      setDraftName(friend.name);
                    }}
                    className="rounded-lg p-1.5 hover:bg-white/10 cursor-pointer"
                    title="Rename friend"
                  >
                    <Pencil className="h-3.5 w-3.5" style={{ color: 'var(--text-secondary)' }} />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeFriend(friend.friendCode)}
                    className="rounded-lg p-1.5 hover:bg-red-500/15 cursor-pointer"
                    title="Remove friend"
                  >
                    <Trash2 className="h-3.5 w-3.5 text-red-400" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={() => setFriendsModalOpen(false)}
          className="mt-5 w-full rounded-2xl py-3 text-sm font-bold ts-surface transition hover:opacity-85 cursor-pointer"
        >
          Close
        </button>
      </div>
    </div>
  );
};
