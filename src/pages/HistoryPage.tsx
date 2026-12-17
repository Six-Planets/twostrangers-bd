import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Heart, MessageSquare, PhoneCall, Mic, Search } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { TopBar } from '../components/TopBar';
import { VoiceMessageBubble } from '../components/VoiceMessageBubble';
import { apiUrl, mediaUrl } from '../lib/api';
import { usePageSeo } from '../lib/seo';
import type { ChatMessage } from '../types';

interface SessionRow {
  id: string;
  mode: string;
  region: string;
  user_a_id: string;
  user_b_id: string;
  compatibility_score?: number;
  started_at: string;
  ended_at?: string;
  end_reason?: string;
  total_messages: number;
  voice_messages: number;
  total_calls: number;
  last_message?: string;
}

interface CallRow {
  id: string;
  call_type: string;
  status: string;
  duration_sec: number;
  started_at: string;
}

export const HistoryPage: React.FC = () => {
  usePageSeo({
    title: 'Saved Chat History — Two Strangers BD',
    description: 'Replay your saved text chats, voice messages, and call logs on Two Strangers BD.',
    path: '/history',
  });
  const { deviceId } = useApp();
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [calls, setCalls] = useState<CallRow[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch(apiUrl(`/api/history/${encodeURIComponent(deviceId)}`));
        if (res.ok) {
          const data = await res.json();
          setSessions(data.sessions || []);
          if (data.sessions?.[0]?.id) {
            setSelectedId(data.sessions[0].id);
          }
        }
      } finally {
        setLoading(false);
      }
    })();
  }, [deviceId]);

  useEffect(() => {
    if (!selectedId) return;
    (async () => {
      const res = await fetch(apiUrl(`/api/history/session/${encodeURIComponent(selectedId)}`));
      if (res.ok) {
        const data = await res.json();
        setMessages(
          (data.messages || []).map((m: Record<string, unknown>) => ({
            id: String(m.id),
            sessionId: String(m.session_id),
            senderId: String(m.sender_id),
            type: (m.type as ChatMessage['type']) || 'text',
            content: String(m.filtered_content || m.raw_content || ''),
            audioUrl: m.audio_url ? String(m.audio_url) : null,
            audioDurationSec: Number(m.audio_duration_sec || 0),
            waveform: Array.isArray(m.waveform) ? (m.waveform as number[]) : [],
            mediaUrl: m.media_url ? String(m.media_url) : null,
            mediaMime: m.media_mime ? String(m.media_mime) : null,
            mediaSizeBytes: Number(m.media_size_bytes || 0),
            mediaName: m.media_name ? String(m.media_name) : null,
            reactions: (m.reactions as Record<string, string>) || {},
            createdAt: String(m.created_at),
          }))
        );
        setCalls(data.calls || []);
      }
    })();
  }, [selectedId]);

  const filteredSessions = sessions.filter(
    (s) =>
      !search.trim() ||
      (s.last_message || '').toLowerCase().includes(search.toLowerCase()) ||
      s.mode.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="min-h-screen pt-16 pb-10 px-4">
      <TopBar />
      <div className="mx-auto max-w-5xl">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold ts-card"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Chat
            </Link>
            <div>
              <h1 className="text-xl font-extrabold tracking-tight">Saved Chat History</h1>
              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                All text chats, voice messages &amp; call logs stored permanently in SQLite
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Session List */}
          <div className="rounded-3xl p-4 ts-card space-y-3">
            <div className="flex items-center gap-2 rounded-2xl px-3 py-2 ts-surface">
              <Search className="h-4 w-4" style={{ color: 'var(--text-muted)' }} />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search conversations..."
                className="w-full bg-transparent text-xs outline-none"
              />
            </div>

            {loading ? (
              <div className="py-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                Loading saved chats...
              </div>
            ) : filteredSessions.length === 0 ? (
              <div className="py-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                No saved chat sessions yet. Start chatting to see your history here!
              </div>
            ) : (
              <div className="max-h-[65vh] space-y-2 overflow-y-auto pr-1">
                {filteredSessions.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSelectedId(s.id)}
                    className="w-full rounded-2xl p-3 text-left transition cursor-pointer"
                    style={{
                      backgroundColor:
                        selectedId === s.id ? 'var(--accent-soft)' : 'var(--bg-surface)',
                      border:
                        selectedId === s.id
                          ? '1px solid var(--accent)'
                          : '1px solid var(--border-subtle)',
                    }}
                  >
                    <div className="flex items-center justify-between text-xs font-extrabold">
                      <span className="flex items-center gap-1.5 capitalize">
                        {s.mode === 'truelove' && <Heart className="h-3.5 w-3.5 text-rose-400" />}
                        {s.mode} Chat
                      </span>
                      <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        {new Date(s.started_at).toLocaleDateString()}
                      </span>
                    </div>
                    <div
                      className="mt-1 truncate text-xs"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {s.last_message || 'No messages yet'}
                    </div>
                    <div
                      className="mt-2 flex items-center gap-3 text-[10px]"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      <span className="flex items-center gap-1">
                        <MessageSquare className="h-3 w-3" /> {s.total_messages}
                      </span>
                      <span className="flex items-center gap-1">
                        <Mic className="h-3 w-3" /> {s.voice_messages}
                      </span>
                      <span className="flex items-center gap-1">
                        <PhoneCall className="h-3 w-3" /> {s.total_calls}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Selected Session Transcript */}
          <div className="md:col-span-2 rounded-3xl p-5 ts-card flex flex-col max-h-[75vh]">
            {!selectedId ? (
              <div className="my-auto text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                Select a chat session to view the saved transcript and replay voice messages.
              </div>
            ) : (
              <>
                {calls.length > 0 && (
                  <div className="mb-3 flex flex-wrap gap-2">
                    {calls.map((c) => (
                      <span
                        key={c.id}
                        className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold ts-surface"
                      >
                        <PhoneCall className="h-3 w-3 text-emerald-400" />
                        {c.call_type} call · {c.status} ({c.duration_sec}s)
                      </span>
                    ))}
                  </div>
                )}

                <div className="flex-1 space-y-2.5 overflow-y-auto pr-1">
                  {messages.length === 0 ? (
                    <div className="py-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                      No messages recorded in this session.
                    </div>
                  ) : (
                    messages.map((m) => {
                      const isSelf = m.senderId === deviceId;
                      if (m.type === 'call_event') {
                        return (
                          <div
                            key={m.id}
                            className="text-center text-[11px] py-1"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            {m.content}
                          </div>
                        );
                      }
                      return (
                        <div key={m.id} className={`flex ${isSelf ? 'justify-end' : 'justify-start'}`}>
                          <div
                            className="max-w-[78%] rounded-2xl px-3.5 py-2 text-sm"
                            style={{
                              backgroundColor: isSelf
                                ? 'var(--bubble-self-bg)'
                                : 'var(--bubble-peer-bg)',
                              color: isSelf
                                ? 'var(--bubble-self-text)'
                                : 'var(--bubble-peer-text)',
                              border: isSelf ? 'none' : '1px solid var(--border-subtle)',
                            }}
                          >
                            {m.type === 'voice' && m.audioUrl ? (
                              <VoiceMessageBubble
                                audioUrl={m.audioUrl}
                                durationSec={m.audioDurationSec}
                                waveform={m.waveform}
                                isSelf={isSelf}
                              />
                            ) : m.type === 'image' && m.mediaUrl ? (
                              <img
                                src={mediaUrl(m.mediaUrl)}
                                alt={m.mediaName || 'Shared image'}
                                className="max-h-56 max-w-full rounded-xl object-cover"
                              />
                            ) : m.type === 'video' && m.mediaUrl ? (
                              <video
                                src={mediaUrl(m.mediaUrl)}
                                controls
                                playsInline
                                preload="metadata"
                                className="max-h-56 max-w-full rounded-xl bg-black"
                              />
                            ) : (
                              <div>{m.content}</div>
                            )}
                            <div className="mt-1 text-[9px] opacity-65">
                              {new Date(m.createdAt).toLocaleTimeString()}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
