import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  ChevronLeft,
  Globe,
  Heart,
  Lock,
  MoreVertical,
  Phone,
  Send,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Video,
  Flag,
  Ban,
  LogOut,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getSocket } from '../lib/socket';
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
import { CallOverlay } from '../components/CallOverlay';
import { ReportModal } from '../components/ReportModal';
import { BanScreen } from '../components/BanScreen';
import { StrikeWarningCard } from '../components/StrikeWarningCard';
import type {
  ActiveCallState,
  ChatMessage,
  ChatMode,
  CompatibilityInfo,
  GenderFilter,
  PeerInfo,
  RegionFilter,
} from '../types';

type ScreenStage = 'landing' | 'rules' | 'searching' | 'chat';

const QUICK_EMOJIS = ['❤️', '😂', '😮', '😢', '👍'];

export const HomePage: React.FC = () => {
  usePageSeo({
    title: 'Two Strangers BD (2 Strangers) — Chat with a Random Stranger in Bangladesh',
    description:
      'Two Strangers BD (2 Strangers): Talk to one random stranger in Bangladesh or worldwide. Free text chat, voice messages, HD voice & video calls, Face Verified TrueLove dating mode, and Chat to Earn.',
    path: '/',
  });
  const {
    deviceId,
    user,
    ban,
    onlineCount,
    setVerifiedModalOpen,
    setTrueLoveModalOpen,
    refreshFriends,
  } = useApp();

  const [stage, setStage] = useState<ScreenStage>('landing');
  const [region, setRegion] = useState<RegionFilter>('worldwide');
  const [mode, setMode] = useState<ChatMode>('random');
  const [genderFilter, setGenderFilter] = useState<GenderFilter>('opposite');
  const [agreed18, setAgreed18] = useState(false);
  const [humanChecked, setHumanChecked] = useState(true); // instant toggleable human check

  const [sessionId, setSessionId] = useState<string | null>(null);
  const [peer, setPeer] = useState<PeerInfo | null>(null);
  const [compatibility, setCompatibility] = useState<CompatibilityInfo | null>(null);
  const [isDemoSession, setIsDemoSession] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [clientWarning, setClientWarning] = useState<string | null>(null);
  const [strikeAlert, setStrikeAlert] = useState<{ count: number; reason: string } | null>(null);
  const [peerTyping, setPeerTyping] = useState(false);
  const [chatEndedReason, setChatEndedReason] = useState<string | null>(null);

  const [nextConfirm, setNextConfirm] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [soundOn, setSoundOn] = useState(() => getSoundEnabled());
  const [reportOpen, setReportOpen] = useState(false);
  const [friendOfferVisible, setFriendOfferVisible] = useState(false);
  const [friendOfferSent, setFriendOfferSent] = useState(false);
  const [friendAddedToast, setFriendAddedToast] = useState<string | null>(null);
  const [incomingInvite, setIncomingInvite] = useState<{ inviteId: string; friendCode: string } | null>(null);
  const [reactTargetId, setReactTargetId] = useState<string | null>(null);

  const [activeCall, setActiveCall] = useState<ActiveCallState | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const typingTimeoutRef = useRef<number | null>(null);
  const sessionIdRef = useRef<string | null>(null);
  sessionIdRef.current = sessionId;

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, peerTyping, friendOfferVisible, chatEndedReason]);

  useEffect(() => {
    const socket = getSocket();

    const onWaiting = () => {
      setStage('searching');
    };

    const onQueueError = ({ message }: { message: string }) => {
      setClientWarning(message);
      setStage('rules');
    };

    const onMatched = (payload: {
      sessionId: string;
      mode: ChatMode;
      region: RegionFilter;
      isDemo?: boolean;
      peer: PeerInfo;
      compatibility?: CompatibilityInfo | null;
    }) => {
      setSessionId(payload.sessionId);
      setMode(payload.mode);
      setPeer(payload.peer);
      setCompatibility(payload.compatibility || null);
      setIsDemoSession(Boolean(payload.isDemo));
      setMessages([]);
      setChatEndedReason(null);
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
        if (prev.some((m) => m.id === msg.id)) return prev;
        return [...prev, msg];
      });
      if (msg.senderId !== deviceId && msg.type !== 'call_event') {
        playChime('message');
        socket.emit('chat:seen', { sessionId: msg.sessionId, messageId: msg.id });
      }
    };

    const onBlocked = (payload: {
      reason: string;
      strike?: { strikeCount: number; banReason?: string };
    }) => {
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

    const onCallOutgoing = (c: { callId: string; sessionId: string; callType: 'voice' | 'video'; isDemo?: boolean }) => {
      setActiveCall({
        callId: c.callId,
        sessionId: c.sessionId,
        callType: c.callType,
        direction: 'outgoing',
        status: 'ringing',
        isDemo: c.isDemo,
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

    const onCallAccepted = (c: { callId: string; sessionId: string; callType: 'voice' | 'video'; isDemo?: boolean }) => {
      setActiveCall((prev) =>
        prev && prev.callId === c.callId
          ? { ...prev, status: 'active', isDemo: c.isDemo, startedAtMs: Date.now() }
          : {
              callId: c.callId,
              sessionId: c.sessionId,
              callType: c.callType,
              direction: 'outgoing',
              status: 'active',
              isDemo: c.isDemo,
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

  // Esc key double-press shortcut for Next
  useEffect(() => {
    if (stage !== 'chat') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleNextClick();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const joinQueue = (chosenMode: ChatMode = mode) => {
    if (!agreed18 || !humanChecked) return;
    if (chosenMode === 'truelove' && !user?.isVerified) {
      setVerifiedModalOpen(true);
      return;
    }
    setStage('searching');
    getSocket().emit('queue:join', {
      mode: chosenMode,
      region,
      genderFilter: chosenMode === 'truelove' ? genderFilter : 'all',
    });
  };

  const startDemoChat = () => {
    getSocket().emit('queue:demo', { mode, region });
  };

  const handleSendText = (textOverride?: string) => {
    const content = (textOverride ?? inputText).trim();
    if (!content || !sessionId || chatEndedReason) return;

    const clientCheck = checkClientMessage(content);
    if (!clientCheck.allowed) {
      setClientWarning(clientCheck.warning || 'Message cannot be sent.');
      setTimeout(() => setClientWarning(null), 3500);
      return;
    }

    getSocket().emit('chat:message', {
      sessionId,
      content,
      clientTempId: 'tmp-' + Date.now(),
    });
    if (!textOverride) setInputText('');
    getSocket().emit('chat:typing', { sessionId, isTyping: false });
  };

  const handleSendVoice = (payload: { audioUrl: string; durationSec: number; waveform: number[] }) => {
    if (!sessionId || chatEndedReason) return;
    getSocket().emit('chat:voice', {
      sessionId,
      audioUrl: payload.audioUrl,
      durationSec: payload.durationSec,
      waveform: payload.waveform,
    });
  };

  const handleTypingChange = (val: string) => {
    setInputText(val);
    if (!sessionId || chatEndedReason) return;
    getSocket().emit('chat:typing', { sessionId, isTyping: val.length > 0 });
    if (typingTimeoutRef.current) window.clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = window.setTimeout(() => {
      getSocket().emit('chat:typing', { sessionId, isTyping: false });
    }, 1500);
  };

  const handleNextClick = () => {
    if (chatEndedReason) {
      joinQueue(mode);
      return;
    }
    if (!nextConfirm) {
      setNextConfirm(true);
      setTimeout(() => setNextConfirm(false), 3000);
      return;
    }
    setNextConfirm(false);
    if (sessionId) {
      getSocket().emit('chat:next', { sessionId });
    }
    joinQueue(mode);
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
    joinQueue(mode);
  };

  const handleReportSubmit = (reason: string) => {
    setReportOpen(false);
    if (!sessionId) return;
    getSocket().emit('report:submit', { sessionId, reason });
    joinQueue(mode);
  };

  const lastSentSelfMsgId = [...messages]
    .reverse()
    .find((m) => m.senderId === deviceId && m.seenAt)?.id;

  const peerLabel =
    peer?.displayName ||
    (mode === 'truelove' ? 'Verified Match' : 'Chatting with a stranger');

  if (ban?.banned) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center px-4 py-16">
        <TopBar />
        <BanScreen ban={ban} />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      {stage !== 'chat' && <TopBar />}

      {/* Incoming Friend Invite Toast */}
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

      {/* STAGE 1: LANDING CARD (Exact twostrangers.bd replica) */}
      {stage === 'landing' && (
        <main className="flex-1 flex flex-col items-center justify-center px-4 pt-16 pb-8">
          <div className="min-h-[calc(100vh-7rem)] flex flex-col items-center justify-center w-full">
            <div className="w-full max-w-[440px] rounded-[28px] p-7 sm:p-9 ts-card">
              <div className="flex flex-col items-start">
                <Logo size={60} hero />
              <div
                className="mt-2.5 text-sm font-bold tracking-tight"
                style={{ color: 'var(--text-secondary)' }}
              >
                Two Strangers
              </div>

              <h1 className="mt-4 text-[34px] sm:text-[38px] font-extrabold leading-[1.08] tracking-[-0.03em]">
                Talk to one random stranger.
              </h1>

              <p className="mt-3 text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>
                Text, voice &amp; video. Instant &amp; verified options.
              </p>

              <div className="mt-4 flex items-center gap-2 text-sm">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                <span className="font-extrabold">{onlineCount.toLocaleString()}</span>
                <span style={{ color: 'var(--text-secondary)' }}>strangers online now</span>
              </div>
            </div>

            {/* Primary CTA + Quick Arrow */}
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
                aria-label="Continue to chat setup"
                className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full ts-btn-primary cursor-pointer"
              >
                <ArrowRight className="h-5 w-5" />
              </button>
            </div>

            {/* TrueLove Quick Entry Pill */}
            <button
              type="button"
              onClick={() => {
                if (!user?.isVerified) {
                  setVerifiedModalOpen(true);
                } else {
                  setMode('truelove');
                  setStage('rules');
                }
              }}
              className="mt-3 w-full flex items-center justify-between rounded-2xl px-4 py-2.5 text-xs font-bold ts-surface transition hover:border-rose-400/40 cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Heart className="h-4 w-4 text-rose-400" />
                <span>TrueLove Dating Mode</span>
              </span>
              <span
                className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                style={{
                  backgroundColor: user?.isVerified
                    ? 'rgba(244,78,99,0.18)'
                    : 'var(--accent-soft)',
                  color: user?.isVerified ? '#FDA4AF' : 'var(--accent)',
                }}
              >
                {user?.isVerified ? 'Unlocked' : 'Face Verify to Unlock'}
              </span>
            </button>

            {/* Saved Chat History Badge */}
            <div className="mt-5 flex justify-center">
              <Link
                to="/history"
                className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold ts-surface transition hover:opacity-85"
                style={{ color: 'var(--accent)' }}
              >
                <Lock className="h-3.5 w-3.5" />
                Saved chat history &amp; verified perks
              </Link>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 text-xs font-medium">
              <span className="flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                No signup required
              </span>
              <span className="flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                Voice &amp; Video calls
              </span>
              <span className="flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                Chat history saved safely
              </span>
            </div>

            <p
              className="mt-4 text-center text-[11px] leading-relaxed"
              style={{ color: 'var(--text-muted)' }}
            >
              All your chats, voice notes, and call logs are saved in your database history for
              instant replay. Face verification unlocks TrueLove Mode &amp; Verified Perks. You
              must be 18 or older to use this site.
            </p>
          </div>

          <footer
            className="mt-8 flex items-center gap-2 text-xs underline-offset-4"
            style={{ color: 'var(--text-muted)' }}
          >
            <Link to="/help" className="hover:underline">Help</Link>
            <span>·</span>
            <Link to="/feedback" className="hover:underline">Feedback</Link>
            <span>·</span>
            <Link to="/safety" className="hover:underline">Safety</Link>
            <span>·</span>
            <Link to="/terms" className="hover:underline">Terms</Link>
            <span>·</span>
            <Link to="/privacy" className="hover:underline">Privacy</Link>
          </footer>
          </div>

          {/* Below-the-fold Semantic SEO & Bangladesh Guide Section */}
          <section
            aria-label="About Two Strangers BD"
            className="mt-16 w-full max-w-3xl rounded-3xl p-6 sm:p-8 ts-card space-y-5"
          >
            <div className="space-y-2">
              <h2 className="text-lg font-extrabold tracking-tight">
                Two Strangers BD (2 Strangers) — Bangladesh&apos;s Modern Random Stranger Chat
              </h2>
              <p className="text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                Welcome to <strong>Two Strangers BD</strong> (also searched as{' '}
                <strong>2 Strangers</strong> or <strong>2 Strangers BD</strong>) — talk one-on-one
                with a random stranger from <strong>Only Bangladesh</strong> (Dhaka, Chattogram,
                Sylhet, Rajshahi, Khulna) or <strong>Worldwide</strong>. Enjoy instant anonymous
                text chat, waveform voice messages, encrypted HD WebRTC voice &amp; video calls,
                and full saved chat history.
              </p>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                বাংলাদেশের সবচেয়ে নিরাপদ ও আধুনিক র‍্যান্ডম স্ট্রেঞ্জার চ্যাট — অপরিচিতদের সাথে
                টেক্সট, ভয়েস মেসেজ, ভয়েস ও ভিডিও কল এবং ফেস ভেরিফাইড TrueLove মোড।
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="rounded-2xl p-4 ts-surface">
                <h3 className="font-extrabold">Only Bangladesh &amp; Worldwide</h3>
                <p className="mt-1 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  Connect instantly with verified Bangladeshi users or meet global friends with
                  automatic Bangla/English safety filtering.
                </p>
              </div>
              <div className="rounded-2xl p-4 ts-surface">
                <h3 className="font-extrabold">Face Verified TrueLove Mode</h3>
                <p className="mt-1 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  Tinder-style biometric face verification unlocks TrueLove Mode to search toward
                  opposite verified genders with compatibility scores.
                </p>
              </div>
              <div className="rounded-2xl p-4 ts-surface">
                <h3 className="font-extrabold">Chat to Earn (Verified Females)</h3>
                <p className="mt-1 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  Female Verified Users earn BDT rewards automatically from active chats, voice
                  notes, and calls, with payouts via bKash &amp; Nagad.
                </p>
              </div>
            </div>
          </section>
        </main>
      )}

      {/* STAGE 2: BEFORE YOU START (Exact rules + Region + Standard/TrueLove Mode + Gender Filter) */}
      {stage === 'rules' && (
        <main className="flex-1 flex flex-col items-center justify-center px-4 pt-16 pb-10">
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

            {/* 6 Community Rule Badges */}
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
              Your chat history is saved to your personal SQLite History. Reported chats are reviewed
              for safety.
            </p>

            {/* Region Selector */}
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

            {/* Chat Mode: Standard vs TrueLove Dating Mode */}
            <div className="mt-3 rounded-3xl p-4 ts-card">
              <div className="mb-2.5 flex items-center justify-between text-xs font-bold">
                <span style={{ color: 'var(--text-secondary)' }}>Choose chat mode</span>
                {user?.isVerified && (
                  <button
                    type="button"
                    onClick={() => setTrueLoveModalOpen(true)}
                    className="text-[11px] font-bold hover:underline cursor-pointer"
                    style={{ color: 'var(--accent)' }}
                  >
                    Edit Dating Profile
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setMode('random')}
                  className="flex flex-col items-start rounded-2xl border p-3 text-left transition cursor-pointer"
                  style={{
                    borderColor: mode === 'random' ? 'var(--accent)' : 'var(--border-subtle)',
                    backgroundColor: mode === 'random' ? 'var(--accent-soft)' : 'var(--bg-surface)',
                  }}
                >
                  <span className="text-xs font-extrabold">Random Chat</span>
                  <span className="mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    Text, voice &amp; video
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (!user?.isVerified) {
                      setVerifiedModalOpen(true);
                    } else {
                      setMode('truelove');
                    }
                  }}
                  className="flex flex-col items-start rounded-2xl border p-3 text-left transition cursor-pointer"
                  style={{
                    borderColor: mode === 'truelove' ? '#F44E63' : 'var(--border-subtle)',
                    backgroundColor:
                      mode === 'truelove' ? 'rgba(244,78,99,0.14)' : 'var(--bg-surface)',
                  }}
                >
                  <span className="flex items-center gap-1.5 text-xs font-extrabold">
                    <Heart className="h-3.5 w-3.5 text-rose-400" />
                    TrueLove Mode
                  </span>
                  <span className="mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {user?.isVerified ? 'Verified dating match' : 'Requires Face Verify'}
                  </span>
                </button>
              </div>

              {/* Opposite Verified Gender Filter in TrueLove Mode */}
              {mode === 'truelove' && user?.isVerified && (
                <div className="mt-3 rounded-2xl p-3 ts-surface">
                  <div className="mb-2 flex items-center justify-between text-[11px] font-bold">
                    <span className="text-rose-300">TrueLove Gender Search Filter</span>
                    <span style={{ color: 'var(--text-muted)' }}>
                      You: {user.verifiedGender === 'female' ? 'Verified Female' : 'Verified Male'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setGenderFilter('opposite')}
                      className={`rounded-xl py-2 text-xs font-bold border cursor-pointer ${
                        genderFilter === 'opposite'
                          ? 'border-rose-400 bg-rose-500/20 text-rose-200'
                          : 'border-white/10'
                      }`}
                    >
                      Only Verified {user.verifiedGender === 'female' ? 'Males' : 'Females'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setGenderFilter('all')}
                      className={`rounded-xl py-2 text-xs font-bold border cursor-pointer ${
                        genderFilter === 'all'
                          ? 'border-rose-400 bg-rose-500/20 text-rose-200'
                          : 'border-white/10'
                      }`}
                    >
                      All Verified Genders
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* 18+ Agreement Checkbox */}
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

            {/* Human Check Box (Replaces external Turnstile on localhost) */}
            <div className="mt-3 flex items-center justify-between rounded-2xl px-4 py-3 ts-card">
              <label className="flex items-center gap-2.5 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={humanChecked}
                  onChange={(e) => setHumanChecked(e.target.checked)}
                  className="h-4 w-4 accent-emerald-500 cursor-pointer"
                />
                <span>Human verification passed</span>
              </label>
              <span className="flex items-center gap-1 text-[11px] font-bold text-emerald-400">
                <UserCheck className="h-3.5 w-3.5" /> Ready
              </span>
            </div>

            {clientWarning && (
              <div className="mt-3 rounded-2xl px-4 py-2.5 text-xs font-semibold text-red-300 bg-red-500/15 border border-red-400/30">
                {clientWarning}
              </div>
            )}

            <button
              type="button"
              disabled={!agreed18 || !humanChecked}
              onClick={() => joinQueue(mode)}
              className="mt-4 w-full h-14 rounded-full text-base font-extrabold ts-btn-primary cursor-pointer"
            >
              {mode === 'truelove' ? 'Find TrueLove Match' : 'Start chatting'}
            </button>
          </div>
        </main>
      )}

      {/* STAGE 3: SEARCHING / QUEUE SCREEN */}
      {stage === 'searching' && (
        <main className="flex-1 flex flex-col items-center justify-center px-4">
          <div className="w-full max-w-md rounded-3xl p-8 text-center ts-card">
            <div className="relative mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-full bg-emerald-500/15">
              <span className="pulse-ring absolute inset-0 rounded-full border-2 border-emerald-400" />
              <Logo size={38} />
            </div>
            <h2 className="text-xl font-extrabold">
              {mode === 'truelove'
                ? 'Searching for a TrueLove match...'
                : 'Looking for someone online...'}
            </h2>
            <p className="mt-2 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {mode === 'truelove'
                ? `Matching with opposite verified gender (${
                    user?.verifiedGender === 'female' ? 'Verified Males' : 'Verified Females'
                  }) · ${region === 'bangladesh' ? 'Bangladesh' : 'Worldwide'}`
                : `Queue: ${region === 'bangladesh' ? 'Only Bangladesh' : 'Worldwide'}`}
            </p>

            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={startDemoChat}
                className="inline-flex items-center justify-center gap-2 rounded-2xl py-3 text-xs font-extrabold ts-btn-primary cursor-pointer"
              >
                <Sparkles className="h-4 w-4" />
                Chat with Demo Stranger Now (Solo Test)
              </button>
              <button
                type="button"
                onClick={() => {
                  getSocket().emit('queue:leave');
                  setStage('rules');
                }}
                className="rounded-2xl py-2.5 text-xs font-bold ts-surface cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </main>
      )}

      {/* STAGE 4: LIVE CHAT ROOM (Exact Two Strangers chat layout + Phase 2 Voice/Video/TrueLove) */}
      {stage === 'chat' && (
        <div className="mx-auto flex h-screen w-full max-w-2xl flex-col px-2 sm:px-4 py-2 sm:py-4">
          <div className="flex flex-1 flex-col overflow-hidden rounded-[26px] ts-card">
            {/* Chat Header */}
            <div
              className="relative flex items-center justify-between border-b px-4 py-3"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex items-center gap-3 min-w-0">
                <Logo size={32} />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-sm font-extrabold">{peerLabel}</span>
                    {peer?.isVerified && (
                      <span
                        title={`Verified ${peer.verifiedGender || 'User'}`}
                        className="inline-flex items-center gap-0.5 rounded-full bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300"
                      >
                        <ShieldCheck className="h-3 w-3" />
                        Verified
                      </span>
                    )}
                    {mode === 'truelove' && compatibility && (
                      <span className="rounded-full bg-rose-500/20 px-2 py-0.5 text-[10px] font-bold text-rose-300">
                        {compatibility.score}% Match
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                    <span className="flex items-center gap-1">
                      <span className="h-2 w-2 rounded-full bg-emerald-400" />
                      <strong>{onlineCount.toLocaleString()}</strong> online
                    </span>
                    {peer?.country && peer.country !== (user?.country || 'BD') && (
                      <span>
                        · {countryFlag(peer.country)} From {countryName(peer.country)}
                      </span>
                    )}
                    {isDemoSession && <span className="text-emerald-400">· Demo Partner</span>}
                  </div>
                </div>
              </div>

              {/* Phase 2 Voice Call, Video Call & 3-dot Menu */}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={Boolean(chatEndedReason)}
                  onClick={() =>
                    sessionId &&
                    getSocket().emit('call:initiate', { sessionId, callType: 'voice' })
                  }
                  title="Start Voice Call"
                  className="flex h-9 w-9 items-center justify-center rounded-full ts-surface transition hover:opacity-85 disabled:opacity-40 cursor-pointer"
                >
                  <Phone className="h-4 w-4 text-emerald-400" />
                </button>
                <button
                  type="button"
                  disabled={Boolean(chatEndedReason)}
                  onClick={() =>
                    sessionId &&
                    getSocket().emit('call:initiate', { sessionId, callType: 'video' })
                  }
                  title="Start Video Call"
                  className="flex h-9 w-9 items-center justify-center rounded-full ts-surface transition hover:opacity-85 disabled:opacity-40 cursor-pointer"
                >
                  <Video className="h-4 w-4 text-emerald-400" />
                </button>

                <button
                  type="button"
                  onClick={() => setMenuOpen((o) => !o)}
                  aria-label="Chat menu"
                  className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/10 cursor-pointer"
                >
                  <MoreVertical className="h-4 w-4" style={{ color: 'var(--text-secondary)' }} />
                </button>

                {menuOpen && (
                  <div
                    className="absolute right-3 top-14 z-30 w-52 rounded-2xl p-1.5 ts-card"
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

            {/* Messages Scroll Area */}
            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-2.5">
              <div className="text-center text-xs py-1" style={{ color: 'var(--text-muted)' }}>
                {mode === 'truelove'
                  ? 'TrueLove Verified Match — say hi and break the ice!'
                  : 'You are now chatting with a stranger. Say hi!'}
              </div>

              {/* TrueLove Match Card & Icebreakers */}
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

              {messages.map((msg) => {
                if (msg.type === 'call_event' || msg.type === 'system') {
                  return (
                    <div
                      key={msg.id}
                      className="text-center text-[11px] py-1"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {msg.content}
                    </div>
                  );
                }

                const isSelf = msg.senderId === deviceId;
                const reactionValues = Object.values(msg.reactions || {});

                return (
                  <div key={msg.id} className="space-y-1">
                    <div className={`flex ${isSelf ? 'justify-end' : 'justify-start'}`}>
                      <div className="group relative max-w-[78%]">
                        <div
                          onClick={() =>
                            setReactTargetId((prev) => (prev === msg.id ? null : msg.id))
                          }
                          className="cursor-pointer rounded-[20px] px-3.5 py-2 text-sm leading-relaxed shadow-xs"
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
                          {msg.type === 'voice' && msg.audioUrl ? (
                            <VoiceMessageBubble
                              audioUrl={msg.audioUrl}
                              durationSec={msg.audioDurationSec}
                              waveform={msg.waveform}
                              isSelf={isSelf}
                            />
                          ) : (
                            <span className="whitespace-pre-wrap break-words">{msg.content}</span>
                          )}
                        </div>

                        {reactionValues.length > 0 && (
                          <div
                            className={`mt-0.5 flex gap-1 ${
                              isSelf ? 'justify-end' : 'justify-start'
                            }`}
                          >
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
                                onClick={() => {
                                  getSocket().emit('chat:react', {
                                    sessionId: msg.sessionId,
                                    messageId: msg.id,
                                    emoji: em,
                                  });
                                  setReactTargetId(null);
                                }}
                                className="text-sm hover:scale-125 transition cursor-pointer"
                              >
                                {em}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    {isSelf && msg.id === lastSentSelfMsgId && (
                      <div
                        className="text-right text-[10px] font-bold pr-1"
                        style={{ color: 'var(--accent)' }}
                      >
                        Seen
                      </div>
                    )}

                    {msg.hadPiiRedacted && isSelf && (
                      <div
                        className="text-center text-[11px] px-4 py-1"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        Some parts were hidden. Phone numbers, links and abusive words are not
                        allowed.
                      </div>
                    )}

                    {msg.safetyNote && !isSelf && (
                      <div className="mx-auto max-w-sm text-center text-[11px] font-medium text-red-400 px-3 py-1">
                        {msg.safetyNote}
                      </div>
                    )}
                  </div>
                );
              })}

              {strikeAlert && (
                <StrikeWarningCard strikeCount={strikeAlert.count} reason={strikeAlert.reason} />
              )}

              {peerTyping && (
                <div className="flex justify-start">
                  <div className="rounded-full px-3.5 py-2 text-xs ts-surface" style={{ color: 'var(--text-muted)' }}>
                    Stranger is typing...
                  </div>
                </div>
              )}

              {/* "Not strangers anymore?" Friend Card */}
              {friendOfferVisible && !friendOfferSent && (
                <div className="mx-auto my-2 max-w-xs rounded-2xl p-4 text-center ts-surface">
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
                      className="rounded-full px-4 py-1.5 text-xs font-bold ts-card cursor-pointer"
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

              {chatEndedReason && (
                <div className="py-3 text-center space-y-2">
                  <div className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                    {chatEndedReason}
                  </div>
                  <button
                    type="button"
                    onClick={() => joinQueue(mode)}
                    className="rounded-full px-5 py-2 text-xs font-extrabold ts-btn-primary cursor-pointer"
                  >
                    Find a new stranger
                  </button>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>

            {clientWarning && (
              <div className="mx-3 mb-2 rounded-xl px-3 py-2 text-xs font-semibold text-red-300 bg-red-500/15 border border-red-400/30">
                {clientWarning}
              </div>
            )}

            {/* Bottom Composer Bar (Exact Two Strangers layout + Voice Recorder) */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendText();
              }}
              className="flex items-center gap-2 border-t px-3 py-3"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <button
                type="button"
                onClick={handleNextClick}
                className="h-10 shrink-0 rounded-full px-4 text-xs font-extrabold transition cursor-pointer"
                style={{
                  backgroundColor: nextConfirm ? 'var(--crimson)' : 'var(--bg-surface)',
                  color: nextConfirm ? '#FFFFFF' : 'var(--text-primary)',
                  border: '1px solid var(--border-strong)',
                }}
                title="Press twice or Esc twice to match someone new"
              >
                {chatEndedReason ? 'New' : nextConfirm ? 'Sure?' : 'Next'}
              </button>

              <input
                value={inputText}
                onChange={(e) => handleTypingChange(e.target.value)}
                disabled={Boolean(chatEndedReason)}
                placeholder="Type a message"
                className="h-10 flex-1 rounded-full border px-4 text-sm outline-none"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--accent)',
                  color: 'var(--text-primary)',
                }}
              />

              <VoiceRecorder
                onSendVoice={handleSendVoice}
                disabled={Boolean(chatEndedReason)}
              />

              <button
                type="submit"
                disabled={!inputText.trim() || Boolean(chatEndedReason)}
                aria-label="Send message"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full ts-btn-primary cursor-pointer"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      )}

      <ReportModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        onSubmit={handleReportSubmit}
      />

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
    </div>
  );
};
