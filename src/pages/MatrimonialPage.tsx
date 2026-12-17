import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Briefcase,
  Check,
  CheckCircle2,
  FileText,
  GraduationCap,
  Heart,
  Loader2,
  MapPin,
  MessageCircle,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Upload,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { TopBar } from '../components/TopBar';
import { apiUrl, mediaUrl } from '../lib/api';
import { getSocket } from '../lib/socket';
import { compressImageFile } from '../lib/faceVerification';
import { usePageSeo } from '../lib/seo';
import type { MatrimonialProfile } from '../types';

const DIVISIONS = [
  'Dhaka',
  'Chattogram',
  'Sylhet',
  'Rajshahi',
  'Khulna',
  'Barishal',
  'Rangpur',
  'Mymensingh',
  'Abroad',
];

const RELIGIONS = ['Islam', 'Hinduism', 'Christianity', 'Buddhism', 'Other'];
const MARITAL_STATUSES = ['Unmarried', 'Divorced', 'Widowed'];
const INCOME_RANGES = [
  'Student / Prefer not to say',
  '৳30,000 – ৳60,000',
  '৳60,000 – ৳1,20,000',
  '৳1,20,000 – ৳2,50,000',
  '৳2,50,000+',
];

interface ProposalRow {
  id: string;
  from_user_id: string;
  to_user_id: string;
  match_score: number;
  note?: string;
  status: 'pending' | 'accepted' | 'declined';
  chat_session_id?: string | null;
  created_at: string;
  peerUserId: string;
  peerCv: MatrimonialProfile | null;
}

interface MatrimonialChatMsg {
  id: string;
  sessionId: string;
  senderId: string;
  content: string;
  createdAt: string;
}

export const MatrimonialPage: React.FC = () => {
  usePageSeo({
    title: 'Matrimonial CV & Matchmaking — Two Strangers BD',
    description:
      'Verified Bangladeshi Matrimonial CV & Biodata matchmaking portal. Create your biodata, check compatibility scores, send proposals, and chat privately after mutual match.',
    path: '/matrimonial',
  });

  const { deviceId, user, setFaceModalOpen } = useApp();
  const isVerified = Boolean(user?.isVerified);

  const [tab, setTab] = useState<'browse' | 'cv' | 'proposals'>('browse');
  const [myCv, setMyCv] = useState<MatrimonialProfile | null>(null);
  const [matches, setMatches] = useState<MatrimonialProfile[]>([]);
  const [incoming, setIncoming] = useState<ProposalRow[]>([]);
  const [outgoing, setOutgoing] = useState<ProposalRow[]>([]);
  const [mutualMatches, setMutualMatches] = useState<ProposalRow[]>([]);

  const [loading, setLoading] = useState(true);
  const [savingCv, setSavingCv] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Filters
  const [filterDivision, setFilterDivision] = useState('Any');
  const [filterReligion, setFilterReligion] = useState('Any');
  const [filterQuery, setFilterQuery] = useState('');

  // CV Form state
  const [fullName, setFullName] = useState('');
  const [gender, setGender] = useState<'male' | 'female'>(
    user?.verifiedGender === 'female' ? 'female' : 'male'
  );
  const [age, setAge] = useState('24');
  const [height, setHeight] = useState(`5'6"`);
  const [maritalStatus, setMaritalStatus] = useState('Unmarried');
  const [religion, setReligion] = useState('Islam');
  const [division, setDivision] = useState('Dhaka');
  const [city, setCity] = useState('');
  const [education, setEducation] = useState('');
  const [profession, setProfession] = useState('');
  const [incomeRange, setIncomeRange] = useState(INCOME_RANGES[0]);
  const [familyInfo, setFamilyInfo] = useState('');
  const [about, setAbout] = useState('');
  const [partnerAgeMin, setPartnerAgeMin] = useState('20');
  const [partnerAgeMax, setPartnerAgeMax] = useState('32');
  const [partnerDivision, setPartnerDivision] = useState('Any');
  const [partnerExpectations, setPartnerExpectations] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);

  // Selected CV modal + proposal note
  const [selectedCv, setSelectedCv] = useState<MatrimonialProfile | null>(null);
  const [proposalNote, setProposalNote] = useState('');
  const [sendingProposal, setSendingProposal] = useState(false);

  // Private Matched Chat modal
  const [activeChat, setActiveChat] = useState<{
    sessionId: string;
    peerCv: MatrimonialProfile | null;
  } | null>(null);
  const [chatMsgs, setChatMsgs] = useState<MatrimonialChatMsg[]>([]);
  const [chatText, setChatText] = useState('');
  const chatBottomRef = useRef<HTMLDivElement | null>(null);

  const loadAll = useCallback(async () => {
    if (!isVerified) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (filterDivision !== 'Any') qs.set('division', filterDivision);
      if (filterReligion !== 'Any') qs.set('religion', filterReligion);
      if (filterQuery.trim()) qs.set('q', filterQuery.trim());

      const [meRes, matchRes, propRes] = await Promise.all([
        fetch(apiUrl(`/api/matrimonial/me/${encodeURIComponent(deviceId)}`)),
        fetch(apiUrl(`/api/matrimonial/matches/${encodeURIComponent(deviceId)}?${qs.toString()}`)),
        fetch(apiUrl(`/api/matrimonial/proposals/${encodeURIComponent(deviceId)}`)),
      ]);

      if (meRes.ok) {
        const d = await meRes.json();
        if (d.profile) {
          const p: MatrimonialProfile = d.profile;
          setMyCv(p);
          setFullName(p.full_name || '');
          setGender(p.gender === 'female' ? 'female' : 'male');
          setAge(String(p.age || 24));
          setHeight(p.height || `5'6"`);
          setMaritalStatus(p.marital_status || 'Unmarried');
          setReligion(p.religion || 'Islam');
          setDivision(p.division || 'Dhaka');
          setCity(p.city || '');
          setEducation(p.education || '');
          setProfession(p.profession || '');
          setIncomeRange(p.income_range || INCOME_RANGES[0]);
          setFamilyInfo(p.family_info || '');
          setAbout(p.about || '');
          setPartnerAgeMin(String(p.partner_age_min || 20));
          setPartnerAgeMax(String(p.partner_age_max || 32));
          setPartnerDivision(p.partner_division || 'Any');
          setPartnerExpectations(p.partner_expectations || '');
        }
      }
      if (matchRes.ok) {
        const d = await matchRes.json();
        setMatches(d.matches || []);
      }
      if (propRes.ok) {
        const d = await propRes.json();
        setIncoming(d.incoming || []);
        setOutgoing(d.outgoing || []);
        setMutualMatches(d.matches || []);
      }
    } finally {
      setLoading(false);
    }
  }, [deviceId, isVerified, filterDivision, filterReligion, filterQuery]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!activeChat) return;
    const socket = getSocket();
    socket.emit('matrimonial:join', { sessionId: activeChat.sessionId });

    const onMsg = (msg: MatrimonialChatMsg) => {
      if (msg.sessionId !== activeChat.sessionId) return;
      setChatMsgs((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
    };
    socket.on('matrimonial:message', onMsg);
    return () => {
      socket.off('matrimonial:message', onMsg);
    };
  }, [activeChat]);

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMsgs.length]);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 640, 0.8);
      setPhotoDataUrl(compressed);
    } catch {
      setNotice({ type: 'err', text: 'Could not read photo file.' });
    }
  };

  const handleSaveCv = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setSavingCv(true);
    try {
      const res = await fetch(apiUrl('/api/matrimonial/profile'), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceId,
          fullName,
          gender,
          age: Number(age),
          height,
          maritalStatus,
          religion,
          division,
          city,
          education,
          profession,
          incomeRange,
          familyInfo,
          about,
          partnerAgeMin: Number(partnerAgeMin),
          partnerAgeMax: Number(partnerAgeMax),
          partnerDivision,
          partnerExpectations,
          photoDataUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save CV');
      setMyCv(data.profile);
      setPhotoDataUrl(null);
      setNotice({ type: 'ok', text: 'Your Matrimonial CV / Biodata is saved & live for matching!' });
      loadAll();
      setTab('browse');
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Save failed' });
    } finally {
      setSavingCv(false);
    }
  };

  const handleSendProposal = async (target: MatrimonialProfile) => {
    setNotice(null);
    if (!myCv) {
      setNotice({ type: 'err', text: 'Please create your Matrimonial CV first before sending proposals.' });
      setSelectedCv(null);
      setTab('cv');
      return;
    }
    setSendingProposal(true);
    try {
      const res = await fetch(apiUrl('/api/matrimonial/proposals'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fromDeviceId: deviceId,
          toUserId: target.user_id,
          note: proposalNote.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not send proposal');
      setNotice({ type: 'ok', text: `Proposal sent to ${target.full_name}! Chat unlocks once accepted.` });
      setProposalNote('');
      setSelectedCv(null);
      loadAll();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Failed to send proposal' });
    } finally {
      setSendingProposal(false);
    }
  };

  const handleRespondProposal = async (proposalId: string, action: 'accept' | 'decline') => {
    setNotice(null);
    const res = await fetch(apiUrl(`/api/matrimonial/proposals/${encodeURIComponent(proposalId)}/respond`), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ deviceId, action }),
    });
    const data = await res.json();
    if (!res.ok) {
      setNotice({ type: 'err', text: data.error || 'Action failed' });
      return;
    }
    setNotice({
      type: 'ok',
      text:
        action === 'accept'
          ? 'Proposal Accepted! Mutual Match unlocked — you can now chat privately.'
          : 'Proposal declined.',
    });
    loadAll();
  };

  const openMatrimonialChat = async (sessionId: string, peerCv: MatrimonialProfile | null) => {
    const res = await fetch(
      apiUrl(`/api/matrimonial/chat/${encodeURIComponent(sessionId)}/${encodeURIComponent(deviceId)}`)
    );
    if (!res.ok) return;
    const data = await res.json();
    setChatMsgs(data.messages || []);
    setActiveChat({ sessionId, peerCv: data.peerCv || peerCv });
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeChat || !chatText.trim()) return;
    getSocket().emit('matrimonial:message', {
      sessionId: activeChat.sessionId,
      content: chatText.trim(),
    });
    setChatText('');
  };

  return (
    <div className="min-h-screen pt-16 pb-14 px-3 sm:px-4">
      <TopBar />

      <div className="mx-auto max-w-4xl space-y-5">
        {/* Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold ts-card"
            >
              <ArrowLeft className="h-4 w-4" />
              Back
            </Link>
            <div>
              <h1 className="text-lg sm:text-xl font-extrabold tracking-tight flex items-center gap-2">
                <Heart className="h-5 w-5 text-rose-400" />
                Matrimonial Portal (পাত্র-পাত্রী)
              </h1>
              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                Verified CV / Biodata Matchmaking · Private chat unlocks only after mutual match
              </p>
            </div>
          </div>
        </div>

        {/* Unverified Gate */}
        {!isVerified ? (
          <div className="mx-auto max-w-md rounded-3xl p-7 text-center ts-card space-y-3">
            <ShieldCheck className="mx-auto h-11 w-11 text-emerald-400" />
            <h2 className="text-lg font-extrabold">Need verification</h2>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              Account verification is necessary for the safety/security of users on 2 strangers
            </p>
            <button
              type="button"
              onClick={() => setFaceModalOpen(true)}
              className="mt-2 inline-flex items-center justify-center gap-2 rounded-full px-6 py-3 text-sm font-extrabold ts-btn-primary cursor-pointer"
            >
              <ShieldCheck className="h-4 w-4" />
              Verify Account Now
            </button>
          </div>
        ) : (
          <>
            {/* Navigation Tabs */}
            <div className="grid grid-cols-3 gap-2 rounded-2xl p-1.5 ts-card">
              <button
                type="button"
                onClick={() => setTab('browse')}
                className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-extrabold cursor-pointer transition ${
                  tab === 'browse' ? 'ts-btn-primary' : 'hover:bg-white/5'
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                <span>Matches ({matches.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setTab('cv')}
                className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-extrabold cursor-pointer transition ${
                  tab === 'cv' ? 'ts-btn-primary' : 'hover:bg-white/5'
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
                <span>{myCv ? 'My CV' : 'Create CV'}</span>
              </button>
              <button
                type="button"
                onClick={() => setTab('proposals')}
                className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-extrabold cursor-pointer transition ${
                  tab === 'proposals' ? 'ts-btn-primary' : 'hover:bg-white/5'
                }`}
              >
                <UserCheck className="h-3.5 w-3.5" />
                <span>Proposals ({incoming.length + mutualMatches.length})</span>
              </button>
            </div>

            {notice && (
              <div
                className="rounded-2xl px-4 py-3 text-xs font-semibold"
                style={{
                  backgroundColor:
                    notice.type === 'ok' ? 'var(--accent-soft)' : 'var(--danger-bg)',
                  color: notice.type === 'ok' ? 'var(--accent)' : 'var(--danger)',
                  border:
                    notice.type === 'ok'
                      ? '1px solid var(--border-strong)'
                      : '1px solid var(--danger-border)',
                }}
              >
                {notice.text}
              </div>
            )}

            {/* TAB 1: BROWSE OPPOSITE GENDER CVs WITH MATCH SCORE */}
            {tab === 'browse' && (
              <div className="space-y-4">
                {!myCv && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-400/35 bg-rose-500/10 p-4 text-xs">
                    <div>
                      <div className="font-extrabold text-rose-300">
                        Create your Matrimonial CV / Biodata to get accurate Match Scores!
                      </div>
                      <p className="mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                        Others will see your verified biodata and send proposals.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTab('cv')}
                      className="rounded-full px-4 py-2 text-xs font-extrabold ts-btn-primary cursor-pointer"
                    >
                      Build My CV
                    </button>
                  </div>
                )}

                {/* Filters */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 rounded-2xl p-3.5 ts-card">
                  <div className="flex items-center gap-2 rounded-xl px-3 py-2 ts-surface">
                    <Search className="h-4 w-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
                    <input
                      value={filterQuery}
                      onChange={(e) => setFilterQuery(e.target.value)}
                      placeholder="Search education, job, city..."
                      className="w-full bg-transparent text-xs outline-none"
                    />
                  </div>
                  <select
                    value={filterDivision}
                    onChange={(e) => setFilterDivision(e.target.value)}
                    className="rounded-xl px-3 py-2 text-xs font-semibold outline-none ts-surface"
                  >
                    <option value="Any">All Divisions</option>
                    {DIVISIONS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                  <select
                    value={filterReligion}
                    onChange={(e) => setFilterReligion(e.target.value)}
                    className="rounded-xl px-3 py-2 text-xs font-semibold outline-none ts-surface"
                  >
                    <option value="Any">All Religions</option>
                    {RELIGIONS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>

                {loading ? (
                  <div className="py-12 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                    <Loader2 className="mx-auto mb-2 h-6 w-6 animate-spin text-emerald-400" />
                    Calculating Match Scores...
                  </div>
                ) : matches.length === 0 ? (
                  <div className="rounded-3xl p-8 text-center ts-card space-y-2">
                    <Heart className="mx-auto h-9 w-9 text-rose-400/60" />
                    <div className="text-sm font-extrabold">No matching biodatas found yet</div>
                    <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                      Publish your Matrimonial CV so verified {gender === 'female' ? 'male' : 'female'} members can discover and match with you!
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {matches.map((cv) => (
                      <div key={cv.user_id} className="rounded-3xl p-4 ts-card flex flex-col justify-between gap-3">
                        <div className="space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-3 min-w-0">
                              {cv.photo_url ? (
                                <img
                                  src={mediaUrl(cv.photo_url)}
                                  alt={cv.full_name}
                                  className="h-12 w-12 rounded-2xl object-cover shrink-0 border border-white/15"
                                />
                              ) : (
                                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-rose-500/15 text-base font-extrabold text-rose-300">
                                  {cv.full_name.slice(0, 1).toUpperCase()}
                                </div>
                              )}
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <h3 className="truncate text-sm font-extrabold">{cv.full_name}</h3>
                                  <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                                </div>
                                <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                                  {cv.age} yrs · {cv.height || '—'} · {cv.religion} · {cv.marital_status}
                                </div>
                              </div>
                            </div>

                            <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-extrabold text-emerald-300">
                              <Sparkles className="h-3 w-3" />
                              {cv.matchScore || 80}% Match
                            </span>
                          </div>

                          <div className="space-y-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
                            {cv.education && (
                              <div className="flex items-center gap-1.5 truncate">
                                <GraduationCap className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                                <span className="truncate">{cv.education}</span>
                              </div>
                            )}
                            {cv.profession && (
                              <div className="flex items-center gap-1.5 truncate">
                                <Briefcase className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                                <span className="truncate">{cv.profession}</span>
                              </div>
                            )}
                            <div className="flex items-center gap-1.5">
                              <MapPin className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                              <span>
                                {cv.city ? `${cv.city}, ` : ''}
                                {cv.division}
                              </span>
                            </div>
                          </div>

                          {cv.matchReasons && cv.matchReasons.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {cv.matchReasons.slice(0, 3).map((r) => (
                                <span
                                  key={r}
                                  className="rounded-full px-2 py-0.5 text-[10px] font-semibold ts-surface"
                                >
                                  {r}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="grid grid-cols-2 gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedCv(cv);
                              setProposalNote('');
                            }}
                            className="rounded-xl py-2 text-xs font-bold ts-surface hover:opacity-85 cursor-pointer"
                          >
                            View Full CV
                          </button>

                          {cv.proposalStatus === 'accepted' && cv.chatSessionId ? (
                            <button
                              type="button"
                              onClick={() => openMatrimonialChat(cv.chatSessionId!, cv)}
                              className="inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-extrabold ts-btn-primary cursor-pointer"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                              Open Chat
                            </button>
                          ) : cv.proposalStatus === 'pending' ? (
                            <span className="inline-flex items-center justify-center rounded-xl py-2 text-xs font-bold bg-amber-500/15 text-amber-300">
                              {cv.proposalDirection === 'sent' ? 'Proposal Sent' : 'Sent You Proposal'}
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedCv(cv);
                                setProposalNote('');
                              }}
                              className="inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-extrabold ts-btn-primary cursor-pointer"
                            >
                              <Heart className="h-3.5 w-3.5" />
                              Send Proposal
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: MY CV / BIODATA BUILDER */}
            {tab === 'cv' && (
              <form onSubmit={handleSaveCv} className="rounded-3xl p-5 sm:p-6 ts-card space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-extrabold">Matrimonial Biodata / CV Builder</h2>
                    <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                      Your CV is used to compute real Match Scores with verified opposite-gender members.
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold ts-surface cursor-pointer hover:opacity-85">
                    <Upload className="h-3.5 w-3.5 text-emerald-400" />
                    {photoDataUrl || myCv?.photo_url ? 'Change Photo' : 'Upload Photo (Optional)'}
                    <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                  </label>
                </div>

                {(photoDataUrl || myCv?.photo_url) && (
                  <img
                    src={photoDataUrl || mediaUrl(myCv?.photo_url)}
                    alt="Biodata preview"
                    className="h-20 w-20 rounded-2xl object-cover border-2 border-emerald-400"
                  />
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-bold">Full Name *</label>
                    <input
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g. Tasnim Rahman"
                      className="w-full rounded-xl px-3.5 py-2.5 text-sm outline-none ts-surface"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-bold">
                      Biodata Gender {user?.isTempVerified ? '(Demo editable)' : '(Verified)'}
                    </label>
                    <select
                      value={gender}
                      disabled={!user?.isTempVerified}
                      onChange={(e) => setGender(e.target.value as 'male' | 'female')}
                      className="w-full rounded-xl px-3.5 py-2.5 text-sm outline-none ts-surface disabled:opacity-70"
                    >
                      <option value="male">Male (পাত্র)</option>
                      <option value="female">Female (পাত্রী)</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-bold">Age *</label>
                    <input
                      type="number"
                      min={18}
                      max={75}
                      required
                      value={age}
                      onChange={(e) => setAge(e.target.value)}
                      className="w-full rounded-xl px-3.5 py-2.5 text-sm outline-none ts-surface"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-bold">Height</label>
                    <input
                      value={height}
                      onChange={(e) => setHeight(e.target.value)}
                      placeholder={`e.g. 5'7"`}
                      className="w-full rounded-xl px-3.5 py-2.5 text-sm outline-none ts-surface"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-bold">Marital Status</label>
                    <select
                      value={maritalStatus}
                      onChange={(e) => setMaritalStatus(e.target.value)}
                      className="w-full rounded-xl px-3.5 py-2.5 text-sm outline-none ts-surface"
                    >
                      {MARITAL_STATUSES.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-bold">Religion</label>
                    <select
                      value={religion}
                      onChange={(e) => setReligion(e.target.value)}
                      className="w-full rounded-xl px-3.5 py-2.5 text-sm outline-none ts-surface"
                    >
                      {RELIGIONS.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-bold">Division</label>
                    <select
                      value={division}
                      onChange={(e) => setDivision(e.target.value)}
                      className="w-full rounded-xl px-3.5 py-2.5 text-sm outline-none ts-surface"
                    >
                      {DIVISIONS.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-bold">City / Area</label>
                    <input
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="e.g. Dhanmondi, Uttara, Agrabad"
                      className="w-full rounded-xl px-3.5 py-2.5 text-sm outline-none ts-surface"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-bold">Education</label>
                    <input
                      value={education}
                      onChange={(e) => setEducation(e.target.value)}
                      placeholder="e.g. B.Sc in CSE (BUET / NSU / DU)"
                      className="w-full rounded-xl px-3.5 py-2.5 text-sm outline-none ts-surface"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-bold">Profession</label>
                    <input
                      value={profession}
                      onChange={(e) => setProfession(e.target.value)}
                      placeholder="e.g. Software Engineer / Doctor / Banker"
                      className="w-full rounded-xl px-3.5 py-2.5 text-sm outline-none ts-surface"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-[11px] font-bold">Monthly Income Range</label>
                    <select
                      value={incomeRange}
                      onChange={(e) => setIncomeRange(e.target.value)}
                      className="w-full rounded-xl px-3.5 py-2.5 text-sm outline-none ts-surface"
                    >
                      {INCOME_RANGES.map((i) => (
                        <option key={i} value={i}>
                          {i}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-[11px] font-bold">Family Background</label>
                    <textarea
                      rows={2}
                      value={familyInfo}
                      onChange={(e) => setFamilyInfo(e.target.value)}
                      placeholder="Father's & Mother's profession, siblings, hometown..."
                      className="w-full rounded-xl px-3.5 py-2.5 text-sm outline-none ts-surface"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-[11px] font-bold">About Me</label>
                    <textarea
                      rows={2}
                      value={about}
                      onChange={(e) => setAbout(e.target.value)}
                      placeholder="Values, lifestyle, interests, and life goals..."
                      className="w-full rounded-xl px-3.5 py-2.5 text-sm outline-none ts-surface"
                    />
                  </div>
                </div>

                {/* Partner Expectations */}
                <div className="rounded-2xl p-4 ts-surface space-y-3">
                  <div className="text-xs font-extrabold">Partner Preferences (Used for Match Score %)</div>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="mb-1 block text-[10px] font-bold">Min Age</label>
                      <input
                        type="number"
                        min={18}
                        max={70}
                        value={partnerAgeMin}
                        onChange={(e) => setPartnerAgeMin(e.target.value)}
                        className="w-full rounded-xl px-3 py-2 text-xs outline-none bg-black/25"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[10px] font-bold">Max Age</label>
                      <input
                        type="number"
                        min={18}
                        max={75}
                        value={partnerAgeMax}
                        onChange={(e) => setPartnerAgeMax(e.target.value)}
                        className="w-full rounded-xl px-3 py-2 text-xs outline-none bg-black/25"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[10px] font-bold">Preferred Division</label>
                      <select
                        value={partnerDivision}
                        onChange={(e) => setPartnerDivision(e.target.value)}
                        className="w-full rounded-xl px-2.5 py-2 text-xs outline-none bg-black/25"
                      >
                        <option value="Any">Any</option>
                        {DIVISIONS.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <textarea
                    rows={2}
                    value={partnerExpectations}
                    onChange={(e) => setPartnerExpectations(e.target.value)}
                    placeholder="What qualities are you looking for in a life partner?"
                    className="w-full rounded-xl px-3 py-2 text-xs outline-none bg-black/25"
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingCv}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-full py-3 text-sm font-extrabold ts-btn-primary cursor-pointer"
                >
                  {savingCv ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4" />
                  )}
                  {savingCv ? 'Saving Biodata...' : 'Save & Publish Matrimonial CV'}
                </button>
              </form>
            )}

            {/* TAB 3: PROPOSALS & MUTUAL MATCHES (CHAT UNLOCKS HERE!) */}
            {tab === 'proposals' && (
              <div className="space-y-4">
                {/* Mutual Matches */}
                <div className="rounded-3xl p-5 ts-card space-y-3">
                  <h2 className="text-sm font-extrabold flex items-center gap-2 text-emerald-400">
                    <CheckCircle2 className="h-4 w-4" />
                    Mutual Matches ({mutualMatches.length}) — Private Chat Unlocked
                  </h2>
                  {mutualMatches.length === 0 ? (
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      No mutual matches yet. Send proposals or accept an incoming proposal to unlock private chat.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {mutualMatches.map((m) => (
                        <div
                          key={m.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl p-3.5 ts-surface"
                        >
                          <div>
                            <div className="text-sm font-extrabold">
                              {m.peerCv?.full_name || 'Verified Match'} · {m.match_score}% Match
                            </div>
                            <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                              {m.peerCv?.age} yrs · {m.peerCv?.profession || m.peerCv?.education} ·{' '}
                              {m.peerCv?.division}
                            </div>
                          </div>
                          {m.chat_session_id && (
                            <button
                              type="button"
                              onClick={() => openMatrimonialChat(m.chat_session_id!, m.peerCv)}
                              className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold ts-btn-primary cursor-pointer"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                              Open Private Chat
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Incoming Proposals */}
                <div className="rounded-3xl p-5 ts-card space-y-3">
                  <h2 className="text-sm font-extrabold">Incoming Proposals ({incoming.length})</h2>
                  {incoming.length === 0 ? (
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      No incoming proposals right now.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {incoming.map((p) => (
                        <div key={p.id} className="rounded-2xl p-3.5 ts-surface space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <div className="text-sm font-extrabold">
                                {p.peerCv?.full_name || 'Verified Member'} · {p.match_score}% Match
                              </div>
                              <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                                {p.peerCv?.age} yrs · {p.peerCv?.education} · {p.peerCv?.division}
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              {p.peerCv && (
                                <button
                                  type="button"
                                  onClick={() => setSelectedCv(p.peerCv)}
                                  className="rounded-xl px-3 py-1.5 text-xs font-bold bg-white/10 cursor-pointer"
                                >
                                  Check CV
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleRespondProposal(p.id, 'accept')}
                                className="inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-extrabold ts-btn-primary cursor-pointer"
                              >
                                <Check className="h-3.5 w-3.5" /> Accept
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRespondProposal(p.id, 'decline')}
                                className="rounded-xl px-3 py-1.5 text-xs font-bold bg-red-500/15 text-red-300 cursor-pointer"
                              >
                                Decline
                              </button>
                            </div>
                          </div>
                          {p.note && (
                            <p className="rounded-xl bg-black/20 px-3 py-2 text-xs italic">
                              “{p.note}”
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Sent Proposals */}
                {outgoing.length > 0 && (
                  <div className="rounded-3xl p-5 ts-card space-y-2.5">
                    <h2 className="text-sm font-extrabold">Sent Proposals ({outgoing.length})</h2>
                    {outgoing.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between rounded-2xl p-3 ts-surface text-xs"
                      >
                        <div>
                          <span className="font-extrabold">{p.peerCv?.full_name}</span> · {p.match_score}% Match
                        </div>
                        <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 font-bold text-amber-300">
                          Waiting Response
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* FULL CV / BIODATA VIEW MODAL */}
      {selectedCv && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-3 sm:p-4"
          onClick={() => setSelectedCv(null)}
        >
          <div
            className="w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-3xl p-5 sm:p-6 ts-card space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                {selectedCv.photo_url ? (
                  <img
                    src={mediaUrl(selectedCv.photo_url)}
                    alt={selectedCv.full_name}
                    className="h-14 w-14 rounded-2xl object-cover"
                  />
                ) : (
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-500/15 text-lg font-extrabold text-rose-300">
                    {selectedCv.full_name.slice(0, 1).toUpperCase()}
                  </div>
                )}
                <div>
                  <h3 className="text-lg font-extrabold flex items-center gap-1.5">
                    {selectedCv.full_name}
                    <ShieldCheck className="h-4 w-4 text-emerald-400" />
                  </h3>
                  <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                    {selectedCv.age} yrs · {selectedCv.height || '—'} · {selectedCv.marital_status} ·{' '}
                    {selectedCv.religion}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCv(null)}
                className="rounded-full p-1.5 hover:bg-white/10 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {selectedCv.matchScore && (
              <div className="rounded-2xl p-3.5 ts-surface flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-emerald-300">
                  Compatibility Score: {selectedCv.matchScore}%
                </span>
                <div className="flex flex-wrap gap-1">
                  {(selectedCv.matchReasons || []).map((r) => (
                    <span key={r} className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
                      {r}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2.5 text-xs">
              <div className="rounded-2xl p-3.5 ts-surface space-y-1.5">
                <div className="font-extrabold uppercase text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  Location &amp; Career
                </div>
                <div><strong>Location:</strong> {selectedCv.city ? `${selectedCv.city}, ` : ''}{selectedCv.division}</div>
                <div><strong>Education:</strong> {selectedCv.education || '—'}</div>
                <div><strong>Profession:</strong> {selectedCv.profession || '—'}</div>
                <div><strong>Income:</strong> {selectedCv.income_range || '—'}</div>
              </div>

              {selectedCv.family_info && (
                <div className="rounded-2xl p-3.5 ts-surface">
                  <div className="font-extrabold uppercase text-[10px] mb-1" style={{ color: 'var(--text-muted)' }}>
                    Family Background
                  </div>
                  <p className="leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    {selectedCv.family_info}
                  </p>
                </div>
              )}

              {selectedCv.about && (
                <div className="rounded-2xl p-3.5 ts-surface">
                  <div className="font-extrabold uppercase text-[10px] mb-1" style={{ color: 'var(--text-muted)' }}>
                    About
                  </div>
                  <p className="leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    {selectedCv.about}
                  </p>
                </div>
              )}

              <div className="rounded-2xl p-3.5 ts-surface">
                <div className="font-extrabold uppercase text-[10px] mb-1" style={{ color: 'var(--text-muted)' }}>
                  Partner Expectations
                </div>
                <div>
                  Age {selectedCv.partner_age_min}–{selectedCv.partner_age_max} · Preferred Division:{' '}
                  {selectedCv.partner_division || 'Any'}
                </div>
                {selectedCv.partner_expectations && (
                  <p className="mt-1 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    {selectedCv.partner_expectations}
                  </p>
                )}
              </div>
            </div>

            {!selectedCv.proposalStatus && (
              <div className="space-y-2.5 pt-1">
                <input
                  value={proposalNote}
                  onChange={(e) => setProposalNote(e.target.value)}
                  placeholder="Optional respectful note with your proposal..."
                  className="w-full rounded-xl px-3.5 py-2.5 text-xs outline-none ts-surface"
                />
                <button
                  type="button"
                  disabled={sendingProposal}
                  onClick={() => handleSendProposal(selectedCv)}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-full py-3 text-sm font-extrabold ts-btn-primary cursor-pointer"
                >
                  {sendingProposal ? <Loader2 className="h-4 w-4 animate-spin" /> : <Heart className="h-4 w-4" />}
                  Send Matrimonial Proposal
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* PRIVATE MATCHED MATRIMONIAL CHAT MODAL */}
      {activeChat && (
        <div
          className="fixed inset-0 z-[85] flex items-center justify-center bg-black/80 p-3"
          onClick={() => setActiveChat(null)}
        >
          <div
            className="flex h-[82dvh] w-full max-w-md flex-col rounded-3xl ts-card overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="flex items-center justify-between px-4 py-3 border-b"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div>
                <div className="text-sm font-extrabold flex items-center gap-1.5">
                  <Heart className="h-4 w-4 text-rose-400" />
                  {activeChat.peerCv?.full_name || 'Matrimonial Match'}
                </div>
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Private Matched Chat · {activeChat.peerCv?.division}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveChat(null)}
                className="rounded-full p-1.5 hover:bg-white/10 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {chatMsgs.length === 0 ? (
                <div className="py-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                  Mutual CV match confirmed! Start your respectful conversation here.
                </div>
              ) : (
                chatMsgs.map((m) => {
                  const isSelf = m.senderId === deviceId;
                  return (
                    <div key={m.id} className={`flex ${isSelf ? 'justify-end' : 'justify-start'}`}>
                      <div
                        className="max-w-[80%] rounded-2xl px-3.5 py-2 text-sm"
                        style={{
                          backgroundColor: isSelf ? 'var(--bubble-self-bg)' : 'var(--bubble-peer-bg)',
                          color: isSelf ? 'var(--bubble-self-text)' : 'var(--bubble-peer-text)',
                        }}
                      >
                        {m.content}
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={chatBottomRef} />
            </div>

            <form
              onSubmit={handleSendChat}
              className="flex items-center gap-2 p-3 border-t"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <input
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                placeholder="Write a message..."
                className="min-w-0 flex-1 rounded-full px-4 py-2.5 text-sm outline-none ts-surface"
              />
              <button
                type="submit"
                disabled={!chatText.trim()}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full ts-btn-primary cursor-pointer"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
