import React, { Suspense, lazy, memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Ban,
  Check,
  ChevronLeft,
  Coins,
  Flag,
  Globe,
  ImagePlus,
  Loader2,
  Lock,
  LogOut,
  Menu,
  Mic,
  MoreVertical,
  Phone,
  Send,
  ShieldCheck,
  Video,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getSocket } from '../lib/socket';
import { apiUrl, mediaUrl } from '../lib/api';
import {
  countryFlag,
  countryName,
  getSoundEnabled,
  playChime,
  setSoundEnabled,
} from '../lib/device';
import { checkClientMessage } from '../lib/clientFilter';
import { usePageSeo } from '../lib/seo';
import { Logo } from '../components/Logo';
import { TopBar } from '../components/TopBar';
import { VoiceRecorder } from '../components/VoiceRecorder';
import { VoiceMessageBubble } from '../components/VoiceMessageBubble';
import { ReportModal } from '../components/ReportModal';
import { BanScreen } from '../components/BanScreen';
import { StrikeWarningCard } from '../components/StrikeWarningCard';
import { ChatMenuSidebar } from '../components/ChatMenuSidebar';
import { MeetNGreetModal } from '../components/MeetNGreetModal';
import type {
  ActiveCallState,
  ChatMessage,
  ChatMode,
  CompatibilityInfo,
  GenderFilter,
  MeetNGreetLaunchOptions,
  PeerInfo,
  RegionFilter,
} from '../types';

const CallOverlay = lazy(() =>
  import('../components/CallOverlay').then((m) => ({ default: m.CallOverlay }))
);

type ScreenStage = 'landing' | 'rules' | 'searching' | 'chat';

const QUICK_EMOJIS = ['❤️', '😂', '😮', '😢', '👍'];

interface MessageRowProps {
  msg: ChatMessage;
  isSelf: boolean;
  isLastSeen: boolean;
  reactTargetId: string | null;
  onToggleReact: (msgId: string) => void;
  onPickEmoji: (msg: ChatMessage, emoji: string) => void;
  onOpenImage: (url: string) => void;
}

const MessageRow = memo<MessageRowProps>(
  ({ msg, isSelf, isLastSeen, reactTargetId, onToggleReact, onPickEmoji, onOpenImage }) => {
    if (msg.type === 'call_event' || msg.type === 'system') {
      return (
        <div className="py-1 text-center text-[11px]" style={{ color: 'var(--text-muted)' }}>
          {msg.content}
        </div>
      );
    }

    const reactionValues = Object.values(msg.reactions || {});
    const isMediaBubble = (msg.type === 'image' || msg.type === 'video') && Boolean(msg.mediaUrl);

    return (
      <div className="space-y-1">
        <div className={`flex ${isSelf ? 'justify-end' : 'justify-start'}`}>
          <div className="group relative max-w-[80%]">
            <div
              onClick={() => {
                if (!isMediaBubble) onToggleReact(msg.id);
              }}
              className={`rounded-[20px] text-[14px] leading-snug shadow-xs ${
                isMediaBubble ? 'p-1.5 overflow-hidden' : 'cursor-pointer px-3.5 py-2'
              }`}
              style={{
                backgroundColor: isSelf ? 'var(--bubble-self-bg)' : 'var(--bubble-peer-bg)',
                color: isSelf ? 'var(--bubble-self-text)' : 'var(--bubble-peer-text)',
                border: isSelf ? 'none' : '1px solid var(--border-subtle)',
              }}
            >
              {msg.type === 'voice' && msg.audioUrl ? (
                <VoiceMessageBubble
                  audioUrl={msg.audioUrl}
                  durationSec={msg.audioDurationSec}
                  waveform={msg.waveform}
                  isSelf={isSelf}
                />
              ) : msg.type === 'image' && msg.mediaUrl ? (
                <img
                  src={mediaUrl(msg.mediaUrl)}
                  alt={msg.mediaName || 'Shared image'}
                  loading="lazy"
                  onClick={() => onOpenImage(mediaUrl(msg.mediaUrl))}
                  className="max-h-64 max-w-[230px] sm:max-w-[280px] rounded-[15px] object-cover cursor-pointer block"
                />
              ) : msg.type === 'video' && msg.mediaUrl ? (
                <video
                  src={mediaUrl(msg.mediaUrl)}
                  controls
                  playsInline
                  preload="metadata"
                  className="max-h-64 max-w-[230px] sm:max-w-[280px] rounded-[15px] bg-black block"
                />
              ) : (
                <span className="whitespace-pre-wrap break-words">{msg.content}</span>
              )}
            </div>

            {reactionValues.length > 0 && (
              <div className={`mt-0.5 flex gap-1 ${isSelf ? 'justify-end' : 'justify-start'}`}>
                <span className="rounded-full px-1.5 py-0.5 text-xs ts-surface">
                  {reactionValues.join(' ')}
                </span>
              </div>
            )}

            {reactTargetId === msg.id && (
              <div
                className={`mt-1 flex items-center gap-1 rounded-full px-2 py-1 ts-card ${
                  isSelf ? 'justify-end' : 'justify-start'
                }`}
              >
                {QUICK_EMOJIS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => onPickEmoji(msg, em)}
                    className="cursor-pointer text-sm transition hover:scale-125"
                  >
                    {em}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {isSelf && isLastSeen && (
          <div className="pr-1 text-right text-[10px] font-bold" style={{ color: 'var(--accent)' }}>
            Seen
          </div>
        )}

        {msg.hadPiiRedacted && isSelf && (
          <div className="px-4 py-1 text-center text-[11px]" style={{ color: 'var(--text-muted)' }}>
            Some parts were hidden. Phone numbers, links and abusive words are not allowed.
          </div>
        )}

        {msg.safetyNote && !isSelf && (
          <div className="mx-auto max-w-sm px-3 py-1 text-center text-[11px] font-medium text-red-400">
            {msg.safetyNote}
          </div>
        )}
      </div>
    );
  }
);

export const HomePage: React.FC = () => {
  usePageSeo({
    title: 'Two Strangers BD (2 Strangers) — Chat with a Random Stranger in Bangladesh',
    description:
      'Two Strangers BD (2 Strangers): Talk to one random stranger in Bangladesh or worldwide. Free instant text chat, voice messages, HD voice & video calls, 25 MB media sharing, Meet n Greet, Matrimonial & Chat to Earn.',
    path: '/',
  });

  const {
    deviceId,
    user,
    ban,
    onlineCount,
    theme,
    toggleTheme,
    setNeedVerificationOpen,
    setMeetModalOpen,
    setMeetModalTab,
    refreshFriends,
  } = useApp();

  const [stage, setStage] = useState<ScreenStage>('landing');
  const [region, setRegion] = useState<RegionFilter>('worldwide');
  const [mode, setMode] = useState<ChatMode>('random');
  const [genderFilter, setGenderFilter] = useState<GenderFilter>('opposite');
  const [agreed18, setAgreed18] = useState(false);

  const [sessionId, setSessionId] = useState<string | null>(null);
  const [peer, setPeer] = useState<PeerInfo | null>(null);
  const [compatibility, setCompatibility] = useState<CompatibilityInfo | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [clientWarning, setClientWarning] = useState<string | null>(null);
  const [strikeAlert, setStrikeAlert] = useState<{ count: number; reason: string } | null>(null);
  const [peerTyping, setPeerTyping] = useState(false);
  const [chatEndedReason, setChatEndedReason] = useState<string | null>(null);
  const [reconnectedNotice, setReconnectedNotice] = useState(false);

  const [nextConfirm, setNextConfirm] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [soundOn, setSoundOn] = useState(() => getSoundEnabled());
  const [reportOpen, setReportOpen] = useState(false);
  const [friendOfferVisible, setFriendOfferVisible] = useState(false);
  const [friendOfferSent, setFriendOfferSent] = useState(false);
  const [friendAddedToast, setFriendAddedToast] = useState<string | null>(null);
  const [incomingInvite, setIncomingInvite] = useState<{ inviteId: string; friendCode: string } | null>(null);
  const [reactTargetId, setReactTargetId] = useState<string | null>(null);
  const [activeCall, setActiveCall] = useState<ActiveCallState | null>(null);
  const [mediaUploading, setMediaUploading] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [paidBoostHint, setPaidBoostHint] = useState(false);
  const [availablePaidEarners, setAvailablePaidEarners] = useState(0);
  const [isPaidSession, setIsPaidSession] = useState(false);
  const [paidRole, setPaidRole] = useState<'payer' | 'earner' | null>(null);
  const [lastMeetOpts, setLastMeetOpts] = useState<MeetNGreetLaunchOptions>({
    genderFilter: 'opposite',
    greeting: '',
    paidPriority: false,
    paidTier: 'text',
    earnerOptIn: false,
  });

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const mediaInputRef = useRef<HTMLInputElement | null>(null);
  const typingTimeoutRef = useRef<number | null>(null);
  const sessionIdRef = useRef<string | null>(null);
  sessionIdRef.current = sessionId;

  const isVerified = Boolean(user?.isVerified);

  const safetyTipText = useMemo(() => {
    const hour = new Date().getHours();
    if (hour >= 22 || hour < 6) {
      return 'Late night tip: never share your phone number or home address, and never agree to meet a stranger alone.';
    }
    return 'Safety tip: never share your phone number, social media or home address, and never agree to meet a stranger alone.';
  }, []);

  // Warm up backend immediately while user is on landing screen
  useEffect(() => {
    fetch(apiUrl('/api/health')).catch(() => {});
  }, []);

  // Smooth 60fps direct scroll without layout thrashing
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    requestAnimationFrame(() => {
      el.scrollTop = el.scrollHeight;
    });
  }, [messages.length, peerTyping, friendOfferVisible, chatEndedReason]);

  useEffect(() => {
    const socket = getSocket();

    const onWaiting = (payload?: { showPaidBoostHint?: boolean; availablePaidEarners?: number }) => {
      setStage('searching');
      setPaidBoostHint(Boolean(payload?.showPaidBoostHint));
      setAvailablePaidEarners(Number(payload?.availablePaidEarners || 0));
    };

    const onQueueError = ({ message }: { message: string }) => {
      setClientWarning(message);
      setStage('rules');
    };

    const onReconnect = () => {
      if (sessionIdRef.current) {
        setReconnectedNotice(true);
      }
    };

    const onMatched = (payload: {
      sessionId: string;
      mode: ChatMode;
      region: RegionFilter;
      isPaid?: boolean;
      paidRole?: 'payer' | 'earner' | null;
      peer: PeerInfo;
      compatibility?: CompatibilityInfo | null;
    }) => {
      setSessionId(payload.sessionId);
      setMode(payload.mode);
      setIsPaidSession(Boolean(payload.isPaid));
      setPaidRole(payload.paidRole || null);
      setPaidBoostHint(false);
      setPeer(payload.peer);
      setCompatibility(payload.compatibility || null);
      setMessages([]);
      setChatEndedReason(null);
      setReconnectedNotice(false);
      setFriendOfferVisible(false);
      setFriendOfferSent(false);
      setFriendAddedToast(null);
      setStrikeAlert(null);
      setNextConfirm(false);
      setPeerTyping(false);
      setStage('chat');
      playChime('match');
    };

    const onMessage = (msg: ChatMessage) => {
      if (msg.sessionId !== sessionIdRef.current) return;
      setMessages((prev) => {
        if (msg.clientTempId) {
          const idx = prev.findIndex((m) => m.id === msg.clientTempId || m.clientTempId === msg.clientTempId);
          if (idx !== -1) {
            const copy = [...prev];
            copy[idx] = msg;
            return copy;
          }
        }
        if (prev.some((m) => m.id === msg.id)) return prev;
        return [...prev, msg];
      });
      if (msg.senderId !== deviceId && msg.type !== 'call_event') {
        playChime('message');
        socket.emit('chat:seen', { sessionId: msg.sessionId, messageId: msg.id });
      }
    };

    const onBlocked = (payload: {
      clientTempId?: string;
      reason: string;
      strike?: { strikeCount: number; banReason?: string };
    }) => {
      if (payload.clientTempId) {
        setMessages((prev) => prev.filter((m) => m.id !== payload.clientTempId));
      }
      setClientWarning(payload.reason);
      if (payload.strike) {
        setStrikeAlert({ count: payload.strike.strikeCount, reason: payload.reason });
      }
      setTimeout(() => setClientWarning(null), 4000);
    };

    const onTyping = ({ sessionId: sid, isTyping }: { sessionId: string; isTyping: boolean }) => {
      if (sid === sessionIdRef.current) setPeerTyping(isTyping);
    };

    const onSeen = ({
      sessionId: sid,
      messageId,
      seenAt,
    }: {
      sessionId: string;
      messageId: string;
      seenAt: string;
    }) => {
      if (sid !== sessionIdRef.current) return;
      setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, seenAt } : m)));
    };

    const onReaction = ({
      sessionId: sid,
      messageId,
      reactions,
    }: {
      sessionId: string;
      messageId: string;
      reactions: Record<string, string>;
    }) => {
      if (sid !== sessionIdRef.current) return;
      setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, reactions } : m)));
    };

    const onEnded = ({ sessionId: sid, reason, bySelf }: { sessionId: string; reason: string; bySelf: boolean }) => {
      if (sid !== sessionIdRef.current) return;
      setActiveCall(null);
      setPeerTyping(false);
      setChatEndedReason(
        bySelf
          ? 'You left the chat.'
          : reason === 'disconnected'
            ? 'Stranger disconnected.'
            : 'Stranger has left the chat.'
      );
    };

    const onFriendOffer = ({ sessionId: sid }: { sessionId: string }) => {
      if (sid === sessionIdRef.current) setFriendOfferVisible(true);
    };

    const onFriendAccepted = ({ friendCode }: { friendCode: string }) => {
      setFriendOfferVisible(false);
      setFriendAddedToast(`You are now friends! (${friendCode}) — saved to Your friends.`);
      refreshFriends();
    };

    const onIncomingInvite = (inv: { inviteId: string; friendCode: string }) => {
      setIncomingInvite(inv);
    };

    const onCallOutgoing = (c: { callId: string; sessionId: string; callType: 'voice' | 'video' }) => {
      setActiveCall({
        callId: c.callId,
        sessionId: c.sessionId,
        callType: c.callType,
        direction: 'outgoing',
        status: 'ringing',
      });
    };

    const onCallIncoming = (c: { callId: string; sessionId: string; callType: 'voice' | 'video' }) => {
      playChime('ring');
      setActiveCall({
        callId: c.callId,
        sessionId: c.sessionId,
        callType: c.callType,
        direction: 'incoming',
        status: 'ringing',
      });
    };

    const onCallAccepted = (c: { callId: string; sessionId: string; callType: 'voice' | 'video' }) => {
      setActiveCall((prev) =>
        prev && prev.callId === c.callId
          ? { ...prev, status: 'active', startedAtMs: Date.now() }
          : {
              callId: c.callId,
              sessionId: c.sessionId,
              callType: c.callType,
              direction: 'outgoing',
              status: 'active',
              startedAtMs: Date.now(),
            }
      );
    };

    const onCallEnded = ({ callId }: { callId: string }) => {
      setActiveCall((prev) => (prev && prev.callId === callId ? null : prev));
    };

    const onCallUpgrade = ({ callId }: { callId: string }) => {
      setActiveCall((prev) => (prev && prev.callId === callId ? { ...prev, callType: 'video' } : prev));
    };

    socket.on('queue:waiting', onWaiting);
    socket.on('queue:error', onQueueError);
    socket.io.on('reconnect', onReconnect);
    socket.on('chat:matched', onMatched);
    socket.on('chat:message', onMessage);
    socket.on('chat:blocked', onBlocked);
    socket.on('chat:typing', onTyping);
    socket.on('chat:seen', onSeen);
    socket.on('chat:reaction', onReaction);
    socket.on('chat:ended', onEnded);
    socket.on('friend:offer', onFriendOffer);
    socket.on('friend:accepted', onFriendAccepted);
    socket.on('friend:incoming_invite', onIncomingInvite);
    socket.on('call:outgoing', onCallOutgoing);
    socket.on('call:incoming', onCallIncoming);
    socket.on('call:accepted', onCallAccepted);
    socket.on('call:ended', onCallEnded);
    socket.on('call:upgrade_video', onCallUpgrade);

    return () => {
      socket.off('queue:waiting', onWaiting);
      socket.off('queue:error', onQueueError);
      socket.io.off('reconnect', onReconnect);
      socket.off('chat:matched', onMatched);
      socket.off('chat:message', onMessage);
      socket.off('chat:blocked', onBlocked);
      socket.off('chat:typing', onTyping);
      socket.off('chat:seen', onSeen);
      socket.off('chat:reaction', onReaction);
      socket.off('chat:ended', onEnded);
      socket.off('friend:offer', onFriendOffer);
      socket.off('friend:accepted', onFriendAccepted);
      socket.off('friend:incoming_invite', onIncomingInvite);
      socket.off('call:outgoing', onCallOutgoing);
      socket.off('call:incoming', onCallIncoming);
      socket.off('call:accepted', onCallAccepted);
      socket.off('call:ended', onCallEnded);
      socket.off('call:upgrade_video', onCallUpgrade);
    };
  }, [deviceId, refreshFriends]);

  const joinQueue = useCallback(
    (
      chosenMode: ChatMode = mode,
      chosenFilter: GenderFilter = genderFilter,
      meetOpts?: Partial<MeetNGreetLaunchOptions>
    ) => {
      const isVerifiedMode = chosenMode !== 'random';
      if (isVerifiedMode && !isVerified) {
        setNeedVerificationOpen(true);
        return;
      }
      setMode(chosenMode);
      setGenderFilter(chosenFilter);
      setPaidBoostHint(false);
      setStage('searching');
      getSocket().emit('queue:join', {
        mode: chosenMode,
        region,
        genderFilter: chosenMode === 'random' ? 'all' : chosenFilter,
        greeting: meetOpts?.greeting ?? (chosenMode === 'meetngreet' ? lastMeetOpts.greeting : ''),
        paidPriority: Boolean(
          chosenMode === 'meetngreet' && (meetOpts?.paidPriority ?? lastMeetOpts.paidPriority)
        ),
        paidTier: meetOpts?.paidTier ?? lastMeetOpts.paidTier,
        earnerOptIn: Boolean(
          chosenMode === 'meetngreet' && (meetOpts?.earnerOptIn ?? lastMeetOpts.earnerOptIn)
        ),
      });
    },
    [mode, genderFilter, isVerified, region, setNeedVerificationOpen, lastMeetOpts]
  );

  const handleStartMeetNGreet = useCallback(
    (opts: MeetNGreetLaunchOptions) => {
      setLastMeetOpts(opts);
      joinQueue('meetngreet', opts.genderFilter, opts);
    },
    [joinQueue]
  );

  const handleNextClick = useCallback(() => {
    if (chatEndedReason) {
      joinQueue(mode, genderFilter);
      return;
    }
    if (!nextConfirm) {
      setNextConfirm(true);
      setTimeout(() => setNextConfirm(false), 3000);
      return;
    }
    setNextConfirm(false);
    if (sessionIdRef.current) {
      getSocket().emit('chat:next', { sessionId: sessionIdRef.current });
    }
    joinQueue(mode, genderFilter);
  }, [chatEndedReason, nextConfirm, joinQueue, mode, genderFilter]);

  const nextClickRef = useRef(handleNextClick);
  nextClickRef.current = handleNextClick;

  useEffect(() => {
    if (stage !== 'chat') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        nextClickRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [stage]);

  const handleSendText = (textOverride?: string) => {
    const content = (textOverride ?? inputText).trim();
    if (!content || !sessionId || chatEndedReason) return;

    const clientCheck = checkClientMessage(content);
    if (!clientCheck.allowed) {
      setClientWarning(clientCheck.warning || 'Message cannot be sent.');
      setTimeout(() => setClientWarning(null), 3500);
      return;
    }

    const tempId = 'tmp-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6);
    const optimisticMsg: ChatMessage = {
      id: tempId,
      clientTempId: tempId,
      sessionId,
      senderId: deviceId,
      type: 'text',
      content,
      reactions: {},
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticMsg]);
    if (!textOverride) setInputText('');

    getSocket().emit('chat:message', {
      sessionId,
      content,
      clientTempId: tempId,
    });
    getSocket().emit('chat:typing', { sessionId, isTyping: false });
  };

  const handleSendVoice = (payload: { audioUrl: string; durationSec: number; waveform: number[] }) => {
    if (!sessionId || chatEndedReason) return;
    if (!isVerified) {
      setNeedVerificationOpen(true);
      return;
    }
    getSocket().emit('chat:voice', {
      sessionId,
      audioUrl: payload.audioUrl,
      durationSec: payload.durationSec,
      waveform: payload.waveform,
    });
  };

  const handleMediaFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !sessionId || chatEndedReason) return;

    if (!isVerified) {
      setNeedVerificationOpen(true);
      return;
    }
    if (!file.type.startsWith('image/') && !file.type.startsWith('video/')) {
      setClientWarning('Only image and video files are supported.');
      setTimeout(() => setClientWarning(null), 3500);
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      setClientWarning('File exceeds the 25 MB limit. Please choose a smaller image or video.');
      setTimeout(() => setClientWarning(null), 4000);
      return;
    }

    setMediaUploading(true);
    try {
      const fd = new FormData();
      fd.append('deviceId', deviceId);
      fd.append('media', file, file.name);
      const res = await fetch(apiUrl('/api/uploads/media'), { method: 'POST', body: fd });
      const data = await res.json();
      if (res.status === 403) {
        setNeedVerificationOpen(true);
        return;
      }
      if (!res.ok) throw new Error(data.error || 'Media upload failed');

      getSocket().emit('chat:media', {
        sessionId,
        mediaUrl: data.mediaUrl,
        mediaType: data.mediaType,
        mimeType: data.mimeType,
        sizeBytes: data.size,
        fileName: data.fileName,
      });
    } catch (err) {
      setClientWarning(err instanceof Error ? err.message : 'Failed to upload media');
      setTimeout(() => setClientWarning(null), 3500);
    } finally {
      setMediaUploading(false);
    }
  };

  const handleCallTrigger = (callType: 'voice' | 'video') => {
    if (chatEndedReason) return;
    if (!isVerified) {
      setNeedVerificationOpen(true);
      return;
    }
    if (sessionId) {
      getSocket().emit('call:initiate', { sessionId, callType });
    }
  };

  const handleTypingChange = (val: string) => {
    setInputText(val);
    if (!sessionId || chatEndedReason) return;
    getSocket().emit('chat:typing', { sessionId, isTyping: val.length > 0 });
    if (typingTimeoutRef.current) window.clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = window.setTimeout(() => {
      getSocket().emit('chat:typing', { sessionId, isTyping: false });
    }, 1400);
  };

  const handleLeaveChat = () => {
    setMenuOpen(false);
    if (sessionId) {
      getSocket().emit('chat:leave', { sessionId });
    }
    setSessionId(null);
    setStage('landing');
  };

  const handleBlock = () => {
    setMenuOpen(false);
    if (!sessionId) return;
    getSocket().emit('block:submit', { sessionId });
    joinQueue(mode, genderFilter);
  };

  const handleReportSubmit = (reason: string) => {
    setReportOpen(false);
    if (!sessionId) return;
    getSocket().emit('report:submit', { sessionId, reason });
    joinQueue(mode, genderFilter);
  };

  const onToggleReact = useCallback((msgId: string) => {
    setReactTargetId((prev) => (prev === msgId ? null : msgId));
  }, []);

  const onPickEmoji = useCallback((msg: ChatMessage, emoji: string) => {
    getSocket().emit('chat:react', {
      sessionId: msg.sessionId,
      messageId: msg.id,
      emoji,
    });
    setReactTargetId(null);
  }, []);

  const lastSentSelfMsgId = [...messages]
    .reverse()
    .find((m) => m.senderId === deviceId && m.seenAt)?.id;

  const peerLabel = chatEndedReason
    ? 'Stranger left'
    : peer?.displayName ||
      (mode === 'matrimonial'
        ? 'Matrimonial Match'
        : mode === 'meetngreet'
          ? 'Meet n Greet'
          : 'Chatting with a stranger');

  if (ban?.banned) {
    return (
      <div className="min-h-[100dvh] flex flex-col items-center justify-center px-4 py-16">
        <TopBar />
        <BanScreen ban={ban} />
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] flex flex-col">
      {stage !== 'chat' && <TopBar />}

      {incomingInvite && (
        <div className="fixed top-16 left-1/2 z-50 -translate-x-1/2 flex items-center gap-3 rounded-2xl px-4 py-3 ts-card">
          <span className="text-xs font-bold">
            Friend {incomingInvite.friendCode} wants to chat!
          </span>
          <button
            type="button"
            onClick={() => {
              getSocket().emit('friend:invite_accept', {
                inviteId: incomingInvite.inviteId,
                accept: true,
              });
              setIncomingInvite(null);
            }}
            className="rounded-xl px-3 py-1 text-xs font-bold ts-btn-primary cursor-pointer"
          >
            Join
          </button>
          <button
            type="button"
            onClick={() => {
              getSocket().emit('friend:invite_accept', {
                inviteId: incomingInvite.inviteId,
                accept: false,
              });
              setIncomingInvite(null);
            }}
            className="rounded-xl px-2.5 py-1 text-xs font-bold ts-surface cursor-pointer"
          >
            No
          </button>
        </div>
      )}

      {/* STAGE 1: LANDING CARD (100% identical to twostrangers.bd + HD 3D icon) */}
      {stage === 'landing' && (
        <main className="flex-1 flex flex-col items-center justify-between px-4 pt-14 pb-5">
          <div className="flex-1 flex items-center justify-center w-full">
            <div className="w-full max-w-[440px] rounded-[26px] p-6 sm:p-9 ts-card">
              <div className="flex flex-col items-start">
                <Logo size={46} hero />
                <div
                  className="mt-2.5 text-sm font-bold tracking-tight"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Two Strangers
                </div>

                <h1 className="mt-3.5 text-[32px] sm:text-[38px] font-extrabold leading-[1.08] tracking-[-0.03em]">
                  Talk to one random stranger.
                </h1>

                <p className="mt-3 text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>
                  Text only. No signup.
                </p>

                <div className="mt-3.5 flex items-center gap-2 text-sm">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                  <span className="font-extrabold">{onlineCount.toLocaleString()}</span>
                  <span style={{ color: 'var(--text-secondary)' }}>strangers online now</span>
                </div>
              </div>

              <div className="mt-6 flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setStage('rules')}
                  className="flex-1 h-14 rounded-full text-base font-extrabold ts-btn-primary cursor-pointer"
                >
                  Start chatting
                </button>
                <button
                  type="button"
                  onClick={() => setStage('rules')}
                  aria-label="Start chatting"
                  className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full ts-btn-primary cursor-pointer"
                >
                  <ArrowRight className="h-5 w-5" />
                </button>
              </div>

              <div className="mt-5 flex justify-center">
                <span
                  className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold ts-surface"
                  style={{ color: 'var(--accent)' }}
                >
                  <Lock className="h-3.5 w-3.5" />
                  Zero history
                </span>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 text-xs font-medium">
                <span className="flex items-center gap-1.5">
                  <Check className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                  No signup, no profile
                </span>
                <span className="flex items-center gap-1.5">
                  <Check className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                  Chats are temporary
                </span>
                <span className="flex items-center gap-1.5">
                  <Check className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                  Deleted when you leave
                </span>
              </div>

              <p
                className="mt-4 text-center text-[11px] leading-relaxed"
                style={{ color: 'var(--text-muted)' }}
              >
                We keep no chat history: a chat is deleted as soon as you both leave it. Only a
                reported chat is kept, for safety review. You must be 18 or older to use this site.
              </p>
            </div>
          </div>

          <footer
            className="mt-5 flex items-center gap-2 text-xs underline-offset-4"
            style={{ color: 'var(--text-muted)' }}
          >
            <Link to="/help" className="hover:underline">Help</Link>
            <span>·</span>
            <Link to="/feedback" className="hover:underline">Feedback</Link>
            <span>·</span>
            <Link to="/terms" className="hover:underline">Terms</Link>
            <span>·</span>
            <Link to="/privacy" className="hover:underline">Privacy</Link>
            <span>·</span>
            <Link to="/2-strangers-bd" className="hover:underline">BD Guide</Link>
          </footer>
        </main>
      )}

      {/* STAGE 2: BEFORE YOU START (100% identical to twostrangers.bd) */}
      {stage === 'rules' && (
        <main className="flex-1 flex flex-col items-center justify-center px-4 pt-14 pb-8">
          <div className="w-full max-w-[460px]">
            <div className="mb-4 flex items-center gap-3">
              <button
                type="button"
                onClick={() => setStage('landing')}
                aria-label="Back"
                className="flex h-9 w-9 items-center justify-center rounded-full ts-card hover:opacity-80 cursor-pointer"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <h1 className="text-xl font-extrabold tracking-tight">Before you start</h1>
            </div>

            <div className="rounded-3xl p-4 ts-card space-y-2.5">
              {[
                { badge: 'AGE 18', text: 'You must be 18 or older. If you are younger, please leave.' },
                { badge: 'RESPECT', text: 'No harassment, threats, bullying or hate.' },
                { badge: 'CLEAN', text: 'No sexual content. Do not send or ask for it.' },
                { badge: 'PRIVATE', text: 'No phone numbers, social media, addresses or links.' },
                { badge: 'NO SPAM', text: 'No ads, scams or selling. Nothing illegal.' },
                { badge: 'REPORT', text: 'Report rule breakers. We review and ban them.' },
              ].map((r) => (
                <div key={r.badge} className="flex items-center gap-3 text-xs">
                  <span
                    className="w-18 shrink-0 rounded-lg px-2 py-1 text-center text-[10px] font-extrabold tracking-wider"
                    style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                  >
                    {r.badge}
                  </span>
                  <span style={{ color: 'var(--text-primary)' }}>{r.text}</span>
                </div>
              ))}
            </div>

            <p className="mt-2.5 px-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Chats are deleted when they end. Reported chats are saved so we can review them.
            </p>

            <div className="mt-4 rounded-3xl p-4 ts-card">
              <div className="mb-2.5 text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
                Who do you want to meet?
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setRegion('worldwide')}
                  className="flex items-center justify-center gap-2 rounded-2xl border py-3 text-xs font-bold transition cursor-pointer"
                  style={{
                    borderColor: region === 'worldwide' ? 'var(--accent)' : 'var(--border-subtle)',
                    backgroundColor: region === 'worldwide' ? 'var(--accent-soft)' : 'var(--bg-surface)',
                  }}
                >
                  <Globe className="h-4 w-4 text-sky-400" />
                  Worldwide
                </button>
                <button
                  type="button"
                  onClick={() => setRegion('bangladesh')}
                  className="flex items-center justify-center gap-2 rounded-2xl border py-3 text-xs font-bold transition cursor-pointer"
                  style={{
                    borderColor: region === 'bangladesh' ? 'var(--accent)' : 'var(--border-subtle)',
                    backgroundColor: region === 'bangladesh' ? 'var(--accent-soft)' : 'var(--bg-surface)',
                  }}
                >
                  <span className="text-[10px] font-extrabold tracking-tighter">BD</span>
                  Only Bangladesh
                </button>
              </div>
            </div>

            <label className="mt-3 flex items-start gap-3 rounded-3xl p-4 ts-card cursor-pointer">
              <input
                type="checkbox"
                checked={agreed18}
                onChange={(e) => setAgreed18(e.target.checked)}
                className="mt-0.5 h-5 w-5 accent-emerald-500 rounded cursor-pointer"
              />
              <span className="text-xs leading-relaxed">
                I am <strong>18 or older</strong> and agree to the rules,{' '}
                <Link to="/terms" className="underline" style={{ color: 'var(--accent)' }}>
                  Terms
                </Link>{' '}
                and{' '}
                <Link to="/privacy" className="underline" style={{ color: 'var(--accent)' }}>
                  Privacy Policy
                </Link>
                .
              </span>
            </label>

            {clientWarning && (
              <div className="mt-3 rounded-2xl px-4 py-2.5 text-xs font-semibold text-red-300 bg-red-500/15 border border-red-400/30">
                {clientWarning}
              </div>
            )}

            <button
              type="button"
              disabled={!agreed18}
              onClick={() => joinQueue('random', 'all')}
              className="mt-4 w-full h-14 rounded-full text-base font-extrabold ts-btn-primary cursor-pointer"
            >
              Start chatting
            </button>
          </div>
        </main>
      )}

      {/* STAGE 3: SEARCHING SCREEN */}
      {stage === 'searching' && (
        <main className="flex-1 flex flex-col items-center justify-center px-4">
          <div className="w-full max-w-md rounded-3xl p-8 text-center ts-card">
            <div className="relative mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-full bg-emerald-500/15">
              <span className="pulse-ring absolute inset-0 rounded-full border-2 border-emerald-400" />
              <Logo size={42} />
            </div>
            <h2 className="text-xl font-extrabold">
              {mode === 'matrimonial'
                ? 'Searching for a Matrimonial match...'
                : mode === 'meetngreet'
                  ? 'Finding someone for Meet n Greet...'
                  : 'Looking for someone online...'}
            </h2>
            <p className="mt-2 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {mode === 'matrimonial'
                ? `Verified Matrimonial Matchmaking · ${region === 'bangladesh' ? 'Only Bangladesh' : 'Worldwide'}`
                : mode === 'meetngreet'
                  ? `Verified Meet n Greet (${genderFilter}) · ${region === 'bangladesh' ? 'Only Bangladesh' : 'Worldwide'}`
                  : `Queue: ${region === 'bangladesh' ? 'Only Bangladesh' : 'Worldwide'}`}
            </p>

            {/* Realistic Paid Priority Option when Male users don't find a free verified female in Meet n Greet */}
            {mode === 'meetngreet' && paidBoostHint && (
              <div className="mt-4 rounded-2xl border border-amber-400/35 bg-amber-500/10 p-3.5 text-left space-y-2.5">
                <div className="flex items-center justify-between text-xs font-extrabold text-amber-300">
                  <span className="inline-flex items-center gap-1.5">
                    <Coins className="h-4 w-4" />
                    No free verified female available?
                  </span>
                  {availablePaidEarners > 0 && (
                    <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] text-emerald-300">
                      {availablePaidEarners} online
                    </span>
                  )}
                </div>
                <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  Use <strong>Paid Priority Tokens</strong> to match directly with Verified Chat-to-Earn women (Text 10 Tokens · Voice Call 15/min · Video Call 25/min).
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      handleStartMeetNGreet({
                        ...lastMeetOpts,
                        genderFilter: 'female',
                        paidPriority: true,
                        paidTier: 'text',
                      })
                    }
                    className="rounded-xl bg-amber-400 py-2 text-[11px] font-extrabold text-amber-950 hover:bg-amber-300 cursor-pointer"
                  >
                    Boost (10 Tokens)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMeetModalTab('shop');
                      setMeetModalOpen(true);
                    }}
                    className="rounded-xl py-2 text-[11px] font-bold ts-surface cursor-pointer"
                  >
                    Buy Tokens ({user?.tokenBalance || 0})
                  </button>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                getSocket().emit('queue:leave');
                setStage('rules');
              }}
              className="mt-6 w-full rounded-full py-3 text-xs font-bold ts-surface transition hover:opacity-85 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </main>
      )}

      {/* STAGE 4: LIVE CHAT PAGE (Full-bleed dot-grid + Floating Header Pill + Floating Bottom Dock) */}
      {stage === 'chat' && (
        <div
          className="mx-auto flex h-[100dvh] w-full max-w-[680px] flex-col"
          style={{ overscrollBehavior: 'contain' }}
        >
          {/* Floating Header Pill */}
          <div className="relative mx-2.5 sm:mx-4 mt-2.5 sm:mt-3 flex items-center justify-between gap-2 rounded-[22px] px-2.5 sm:px-3.5 py-2.5 ts-card shrink-0">
            <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1">
              {/* Menu Bar button: ONLY opens sidebar when pressed */}
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open menu sidebar"
                title="Perks & Menu"
                className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-full ts-surface transition hover:opacity-85 cursor-pointer"
              >
                <Menu className="h-4 w-4" style={{ color: 'var(--text-primary)' }} />
              </button>

              <Logo size={34} />

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-[14px] sm:text-[15px] font-extrabold tracking-tight">
                    {peerLabel}
                  </span>
                  {peer?.isVerified && !chatEndedReason && (
                    <span
                      title={`Verified ${peer.verifiedGender || 'User'}`}
                      className="inline-flex shrink-0 items-center rounded-full bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300"
                    >
                      <ShieldCheck className="h-3 w-3" />
                    </span>
                  )}
                  {mode === 'truelove' && compatibility && !chatEndedReason && (
                    <span className="shrink-0 rounded-full bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-bold text-rose-300">
                      {compatibility.score}%
                    </span>
                  )}
                </div>
                <div
                  className="flex items-center gap-1.5 text-[11px] sm:text-xs leading-tight"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-400" />
                  <span className="truncate">
                    <strong>{onlineCount.toLocaleString()}</strong> online
                    {peer?.country && peer.country !== (user?.country || 'BD') && (
                      <span>
                        {' '}· {countryFlag(peer.country)} From {countryName(peer.country)}
                      </span>
                    )}
                  </span>
                </div>
              </div>
            </div>

            {/* Voice Call & Video Call (Locked when unverified) + 3-dot menu */}
            <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
              <button
                type="button"
                disabled={Boolean(chatEndedReason)}
                onClick={() => handleCallTrigger('voice')}
                title={isVerified ? 'Audio Call' : 'Audio Call (Verification required)'}
                aria-label={isVerified ? 'Audio Call' : 'Audio Call (Verification required)'}
                className="relative flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full ts-surface transition hover:opacity-85 disabled:opacity-40 cursor-pointer"
              >
                <Phone
                  className="h-4 w-4"
                  style={{ color: isVerified ? 'var(--accent)' : 'var(--text-muted)' }}
                />
                {!isVerified && (
                  <span className="absolute -bottom-0.5 -right-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-neutral-900 border border-white/20">
                    <Lock className="h-2 w-2 text-amber-300" />
                  </span>
                )}
              </button>

              <button
                type="button"
                disabled={Boolean(chatEndedReason)}
                onClick={() => handleCallTrigger('video')}
                title={isVerified ? 'Video Call' : 'Video Call (Verification required)'}
                aria-label={isVerified ? 'Video Call' : 'Video Call (Verification required)'}
                className="relative flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full ts-surface transition hover:opacity-85 disabled:opacity-40 cursor-pointer"
              >
                <Video
                  className="h-4 w-4"
                  style={{ color: isVerified ? 'var(--accent)' : 'var(--text-muted)' }}
                />
                {!isVerified && (
                  <span className="absolute -bottom-0.5 -right-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-neutral-900 border border-white/20">
                    <Lock className="h-2 w-2 text-amber-300" />
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setMenuOpen((o) => !o)}
                aria-label="Chat menu"
                className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full hover:bg-white/10 cursor-pointer"
              >
                <MoreVertical className="h-4 w-4" style={{ color: 'var(--text-secondary)' }} />
              </button>

              {menuOpen && (
                <div
                  className="absolute right-2 top-13 z-30 w-52 rounded-2xl p-1.5 ts-card"
                  onMouseLeave={() => setMenuOpen(false)}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setReportOpen(true);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-red-400 hover:bg-red-500/10 cursor-pointer"
                  >
                    <Flag className="h-4 w-4" />
                    Report stranger
                  </button>
                  <button
                    type="button"
                    onClick={handleBlock}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold hover:bg-white/10 cursor-pointer"
                  >
                    <Ban className="h-4 w-4" />
                    Block for 30 days
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !soundOn;
                      setSoundOn(next);
                      setSoundEnabled(next);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold hover:bg-white/10 cursor-pointer"
                  >
                    {soundOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
                    Sound: {soundOn ? 'On' : 'Off'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      toggleTheme();
                      setMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold hover:bg-white/10 cursor-pointer"
                  >
                    Theme: {theme === 'dark' ? 'Switch to Light' : 'Switch to Dark'}
                  </button>
                  <button
                    type="button"
                    onClick={handleLeaveChat}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold hover:bg-white/10 cursor-pointer"
                  >
                    <LogOut className="h-4 w-4" />
                    End chat
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Full-Bleed Dot-Grid Messages Scroll Area */}
          <div
            ref={scrollContainerRef}
            className="flex-1 overflow-y-auto px-3 sm:px-5 py-4 space-y-3"
          >
            <div className="text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              {mode === 'meetngreet'
                ? isPaidSession
                  ? paidRole === 'earner'
                    ? 'Meet n Greet Paid Session · Chat-to-Earn Active (70% Share)'
                    : `Meet n Greet Paid Priority · Balance: ${user?.tokenBalance || 0} Tokens`
                  : 'Verified Meet n Greet — say hi!'
                : 'You are now chatting with a stranger. Say hi!'}
            </div>

            {/* Exact Time-Aware Safety Tip Card (matches twostrangers.bd mobile) */}
            <div className="mx-auto max-w-md rounded-2xl px-4 py-3 text-center text-xs leading-relaxed ts-tip-card">
              {safetyTipText}
            </div>

            {mode === 'truelove' && compatibility && (
              <div className="mx-auto max-w-md rounded-2xl border border-rose-400/30 bg-rose-500/10 p-3.5 text-xs">
                <div className="flex items-center justify-between font-extrabold text-rose-300">
                  <span>
                    {peer?.displayName || 'Verified Match'} · {peer?.estimatedAge || '18+'} ·{' '}
                    {peer?.verifiedGender === 'female' ? 'Female' : 'Male'}
                  </span>
                  <span>{compatibility.score}% Compatible</span>
                </div>
                {peer?.bio && (
                  <p className="mt-1 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                    {peer.bio}
                  </p>
                )}
                {compatibility.sharedInterests.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {compatibility.sharedInterests.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full bg-rose-400/20 px-2 py-0.5 text-[10px] font-bold text-rose-200"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
                {messages.length === 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {compatibility.icebreakers.slice(0, 2).map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => handleSendText(q)}
                        className="rounded-xl bg-white/10 px-2.5 py-1 text-[11px] hover:bg-white/15 cursor-pointer text-left"
                      >
                        “{q}”
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {messages.map((msg) => (
              <MessageRow
                key={msg.id}
                msg={msg}
                isSelf={msg.senderId === deviceId}
                isLastSeen={msg.id === lastSentSelfMsgId}
                reactTargetId={reactTargetId}
                onToggleReact={onToggleReact}
                onPickEmoji={onPickEmoji}
                onOpenImage={setLightboxUrl}
              />
            ))}

            {strikeAlert && (
              <StrikeWarningCard strikeCount={strikeAlert.count} reason={strikeAlert.reason} />
            )}

            {peerTyping && (
              <div className="flex justify-start">
                <div
                  className="rounded-full px-3.5 py-2 text-xs ts-surface"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Stranger is typing...
                </div>
              </div>
            )}

            {friendOfferVisible && !friendOfferSent && (
              <div className="mx-auto my-2 max-w-xs rounded-2xl p-4 text-center ts-card">
                <div className="text-xs font-extrabold">👋 Not strangers anymore?</div>
                <div className="mt-3 flex justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setFriendOfferSent(true);
                      getSocket().emit('friend:respond', { sessionId, accept: true });
                    }}
                    className="rounded-full px-4 py-1.5 text-xs font-bold ts-btn-primary cursor-pointer"
                  >
                    Stay in touch
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFriendOfferVisible(false);
                      getSocket().emit('friend:respond', { sessionId, accept: false });
                    }}
                    className="rounded-full px-4 py-1.5 text-xs font-bold ts-surface cursor-pointer"
                  >
                    No thanks
                  </button>
                </div>
              </div>
            )}

            {friendOfferSent && !friendAddedToast && (
              <div className="text-center text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Waiting to see if they want to stay in touch too...
              </div>
            )}

            {friendAddedToast && (
              <div
                className="mx-auto max-w-xs rounded-2xl p-3 text-center text-xs font-bold"
                style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
              >
                {friendAddedToast}
              </div>
            )}

            {reconnectedNotice && (
              <div className="text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                Reconnected. Your chat is still here.
              </div>
            )}

            {/* Exact Chat Over Card (matches twostrangers.bd mobile screenshot 3) */}
            {chatEndedReason && (
              <div className="py-2 space-y-3">
                <div className="text-center text-xs font-semibold text-red-400">
                  {chatEndedReason}
                </div>
                <div className="mx-auto w-full max-w-[340px] rounded-[22px] p-5 text-center ts-card">
                  <div className="text-sm font-extrabold">Chat over. Talk to someone new?</div>
                  <div className="mt-4 grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setSessionId(null);
                        setStage('landing');
                      }}
                      className="h-11 rounded-2xl text-xs font-extrabold ts-surface transition hover:opacity-85 cursor-pointer"
                    >
                      Home
                    </button>
                    <button
                      type="button"
                      onClick={() => joinQueue(mode, genderFilter)}
                      className="h-11 rounded-2xl text-xs font-extrabold ts-btn-primary cursor-pointer"
                    >
                      New chat
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {clientWarning && (
            <div className="mx-3 mb-2 rounded-xl px-3 py-2 text-xs font-semibold text-red-300 bg-red-500/15 border border-red-400/30">
              {clientWarning}
            </div>
          )}

          {/* Floating Bottom Composer Dock (matches twostrangers.bd mobile + Send button 100% visible!) */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendText();
            }}
            className="mx-2 sm:mx-4 mb-2.5 sm:mb-3 flex items-center gap-1 sm:gap-2 rounded-[28px] p-1.5 ts-card shrink-0"
          >
            <button
              type="button"
              onClick={handleNextClick}
              className={`h-10 sm:h-11 shrink-0 rounded-full px-3.5 sm:px-5 text-sm font-extrabold cursor-pointer ${
                nextConfirm ? 'bg-red-500 text-white' : 'ts-next-btn'
              }`}
              title="Press twice or Esc twice to match someone new"
            >
              {chatEndedReason ? 'New' : nextConfirm ? 'Sure?' : 'Next'}
            </button>

            <input
              value={inputText}
              onChange={(e) => handleTypingChange(e.target.value)}
              disabled={Boolean(chatEndedReason)}
              placeholder="Type a message"
              className="min-w-0 w-full flex-1 h-10 sm:h-11 rounded-full px-3 sm:px-3.5 text-[16px] sm:text-sm outline-none"
              style={{
                backgroundColor: 'var(--bg-surface-2)',
                color: 'var(--text-primary)',
              }}
            />

            <input
              ref={mediaInputRef}
              type="file"
              accept="image/*,video/*"
              onChange={handleMediaFileChange}
              className="hidden"
            />

            {/* Image & Video Sharing Button (up to 25 MB, Locked when unverified) */}
            <button
              type="button"
              disabled={Boolean(chatEndedReason) || mediaUploading}
              onClick={() => {
                if (!isVerified) {
                  setNeedVerificationOpen(true);
                  return;
                }
                mediaInputRef.current?.click();
              }}
              title={
                isVerified
                  ? 'Share image or video (up to 25 MB)'
                  : 'Image & video sharing (Verification required)'
              }
              aria-label={
                isVerified
                  ? 'Share image or video (up to 25 MB)'
                  : 'Image & video sharing (Verification required)'
              }
              className="relative inline-flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-full transition hover:bg-white/10 disabled:opacity-40 cursor-pointer"
            >
              {mediaUploading ? (
                <Loader2 className="h-4 w-4 animate-spin" style={{ color: 'var(--accent)' }} />
              ) : (
                <ImagePlus
                  className="h-4 w-4"
                  style={{ color: isVerified ? 'var(--text-secondary)' : 'var(--text-muted)' }}
                />
              )}
              {!isVerified && (
                <span className="absolute -bottom-0.5 -right-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-neutral-900 border border-white/20">
                  <Lock className="h-2 w-2 text-amber-300" />
                </span>
              )}
            </button>

            {/* Voice Message Button (Locked when unverified) */}
            {isVerified ? (
              <VoiceRecorder
                onSendVoice={handleSendVoice}
                disabled={Boolean(chatEndedReason)}
              />
            ) : (
              <button
                type="button"
                disabled={Boolean(chatEndedReason)}
                onClick={() => setNeedVerificationOpen(true)}
                title="Voice message (Verification required)"
                aria-label="Voice message (Verification required)"
                className="relative inline-flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-full transition hover:bg-white/10 disabled:opacity-40 cursor-pointer"
              >
                <Mic className="h-4 w-4" style={{ color: 'var(--text-muted)' }} />
                <span className="absolute -bottom-0.5 -right-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-neutral-900 border border-white/20">
                  <Lock className="h-2 w-2 text-amber-300" />
                </span>
              </button>
            )}

            <button
              type="submit"
              disabled={!inputText.trim() || Boolean(chatEndedReason)}
              aria-label="Send message"
              className="flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-full ts-btn-primary cursor-pointer"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}

      {/* Slide-out Chat Sidebar (ONLY opens when Menu button is pressed) */}
      <ChatMenuSidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        currentMode={mode}
        genderFilter={genderFilter}
        onSwitchMode={(nextMode, nextFilter) => {
          setMode(nextMode);
          setGenderFilter(nextFilter);
          joinQueue(nextMode, nextFilter);
        }}
      />

      <MeetNGreetModal onStartMeetNGreet={handleStartMeetNGreet} />

      <ReportModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        onSubmit={handleReportSubmit}
      />

      {lightboxUrl && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/90 p-4"
          onClick={() => setLightboxUrl(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            aria-label="Close preview"
            className="absolute right-4 top-4 rounded-full bg-white/15 p-2 text-white hover:bg-white/25 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={lightboxUrl}
            alt="Full preview"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[88dvh] max-w-[94vw] rounded-2xl object-contain shadow-2xl"
          />
        </div>
      )}

      <Suspense fallback={null}>
        {activeCall && (
          <CallOverlay
            call={activeCall}
            peerLabel={peerLabel}
            onAccept={() => {
              if (activeCall) getSocket().emit('call:accept', { callId: activeCall.callId });
            }}
            onDecline={() => {
              if (activeCall) {
                getSocket().emit('call:decline', { callId: activeCall.callId });
                setActiveCall(null);
              }
            }}
            onEnd={() => {
              if (activeCall) {
                getSocket().emit('call:end', { callId: activeCall.callId });
                setActiveCall(null);
              }
            }}
            onUpgradeToVideo={() => {
              if (activeCall) {
                getSocket().emit('call:upgrade_video', { callId: activeCall.callId });
                setActiveCall((prev) => (prev ? { ...prev, callType: 'video' } : prev));
              }
            }}
          />
        )}
      </Suspense>
    </div>
  );
};
