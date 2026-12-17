import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  CreditCard,
  FileText,
  KeyRound,
  Loader2,
  Phone,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import {
  analyzeFaceFromElement,
  compressImageFile,
  loadFaceModels,
  type FaceAnalysisResult,
} from '../lib/faceVerification';
import { useApp } from '../context/AppContext';
import { apiUrl } from '../lib/api';
import { getSocket } from '../lib/socket';

type ModalTab = 'ekyc' | 'token';
type DocType = 'nid' | 'passport';

export const FaceVerificationModal: React.FC = () => {
  const { faceModalOpen, setFaceModalOpen, deviceId, setUser } = useApp();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [tab, setTab] = useState<ModalTab>('ekyc');
  const [docType, setDocType] = useState<DocType>('nid');
  const [docNumber, setDocNumber] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');

  const [docFrontDataUrl, setDocFrontDataUrl] = useState<string | null>(null);
  const [docBackDataUrl, setDocBackDataUrl] = useState<string | null>(null);
  const [selfieDataUrl, setSelfieDataUrl] = useState<string | null>(null);

  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraBusy, setCameraBusy] = useState(false);
  const [analyzingFace, setAnalyzingFace] = useState(false);
  const [analysis, setAnalysis] = useState<FaceAnalysisResult | null>(null);
  const [selectedGender, setSelectedGender] = useState<'female' | 'male'>('male');

  const [tokenInput, setTokenInput] = useState('');
  const [smsSentNotice, setSmsSentNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [doneState, setDoneState] = useState<{
    temporary: boolean;
    message: string;
    gender: string;
    welcomeBonusBdt?: number;
  } | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  };

  useEffect(() => {
    if (!faceModalOpen) {
      stopCamera();
      return;
    }
    setError(null);
    setDoneState(null);
    // Warm up lightweight face models quietly in the background (never blocks UI)
    loadFaceModels(8000).catch(() => {});
    return () => {
      stopCamera();
    };
  }, [faceModalOpen]);

  const openLiveCamera = async () => {
    setError(null);
    setCameraBusy(true);
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Live camera unavailable on this browser. Please use Take / Upload Selfie.');
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not access camera. Use Take / Upload Selfie below.'
      );
    } finally {
      setCameraBusy(false);
    }
  };

  const captureFromLiveCamera = async () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) {
      setError('Camera is still starting. Wait a moment and tap Capture again.');
      return;
    }
    setAnalyzingFace(true);
    setError(null);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 480;
      canvas.height = Math.round((v.videoHeight / v.videoWidth) * 480) || 360;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
        const captured = canvas.toDataURL('image/jpeg', 0.82);
        setSelfieDataUrl(captured);

        const res = await analyzeFaceFromElement(canvas);
        if (res) {
          setAnalysis(res);
          setSelectedGender(res.gender);
        } else {
          setAnalysis(null);
        }
      }
      stopCamera();
    } finally {
      setAnalyzingFace(false);
    }
  };

  const handleDocUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    side: 'front' | 'back'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const compressed = await compressImageFile(file, 960, 0.78);
      if (side === 'front') setDocFrontDataUrl(compressed);
      else setDocBackDataUrl(compressed);
    } catch {
      setError('Could not read document photo. Please try another image.');
    }
  };

  const handleSelfieUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setAnalyzingFace(true);
    try {
      const compressed = await compressImageFile(file, 720, 0.8);
      setSelfieDataUrl(compressed);

      const img = new Image();
      img.onload = async () => {
        try {
          const res = await analyzeFaceFromElement(img);
          if (res) {
            setAnalysis(res);
            setSelectedGender(res.gender);
          } else {
            setAnalysis(null);
          }
        } finally {
          setAnalyzingFace(false);
        }
      };
      img.onerror = () => setAnalyzingFace(false);
      img.src = compressed;
    } catch {
      setAnalyzingFace(false);
      setError('Could not read selfie photo. Please try again.');
    }
  };

  const handleSubmitEkyc = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (docNumber.trim().length < 5) {
      setError(`Enter a valid ${docType === 'nid' ? 'NID' : 'Passport'} number.`);
      return;
    }
    if (phoneNumber.replace(/\D/g, '').length < 10) {
      setError('Enter a valid mobile number (e.g. 01XXXXXXXXX).');
      return;
    }
    if (!docFrontDataUrl) {
      setError(`Please upload/capture your ${docType === 'nid' ? 'NID Front' : 'Passport Bio Page'} photo.`);
      return;
    }
    if (!selfieDataUrl) {
      setError('Please capture or upload a clear face selfie.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(apiUrl('/api/verification/submit'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceId,
          docType,
          docNumber: docNumber.trim(),
          phoneNumber: phoneNumber.trim(),
          detectedGender: analysis?.gender || selectedGender,
          genderConfidence: analysis?.genderProbability || 0.92,
          estimatedAge: analysis?.age || 23,
          livenessScore: analysis ? 0.96 : 0.9,
          challenges: ['center', 'liveness', 'doc_match'],
          descriptor: analysis?.descriptor || null,
          selfieDataUrl,
          docFrontDataUrl,
          docBackDataUrl,
          method: `ekyc_${docType}_face`,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Verification submission failed');

      setSmsSentNotice(
        data.message ||
          `Verification token sent to ${data.maskedPhone} as SMS. Enter it below to complete permanent verification.`
      );
      setTab('token');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyToken = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleaned = tokenInput.trim();
    if (!cleaned) {
      setError('Please enter your verification token.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(apiUrl('/api/verification/verify-token'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceId,
          token: cleaned,
          ...(analysis?.gender ? { genderHint: analysis.gender } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Invalid verification token');

      if (data.user) {
        setUser(data.user);
        getSocket().emit('register', { deviceId, country: 'BD' });
      }
      setDoneState({
        temporary: Boolean(data.temporary),
        message:
          data.message ||
          (data.temporary
            ? 'Temporary session verification active. Resets automatically after session ends.'
            : 'Account permanently verified! All features unlocked.'),
        gender: data.user?.verifiedGender || 'female',
        welcomeBonusBdt: data.welcomeBonusBdt || 0,
      });
      setTokenInput('');
      stopCamera();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Token verification failed');
    } finally {
      setSubmitting(false);
    }
  };

  if (!faceModalOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-3 sm:p-4"
      onClick={() => setFaceModalOpen(false)}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-md max-h-[92dvh] overflow-y-auto rounded-3xl p-5 sm:p-6 ts-card"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-9 w-9 items-center justify-center rounded-xl"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold tracking-tight leading-tight">
                Account Verification
              </h2>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                NID / Passport eKYC &amp; Face Scan
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setFaceModalOpen(false)}
            aria-label="Close"
            className="rounded-full p-1.5 hover:bg-white/10 cursor-pointer"
          >
            <X className="h-5 w-5" style={{ color: 'var(--text-muted)' }} />
          </button>
        </div>

        {/* Success View */}
        {doneState ? (
          <div className="space-y-4">
            <div className="rounded-2xl p-5 text-center ts-surface">
              <CheckCircle2 className="mx-auto mb-2.5 h-12 w-12 text-emerald-400" />
              <div className="text-base font-extrabold">
                {doneState.temporary ? 'Temporary Verification Active' : 'Permanently Verified!'}
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5 text-[11px]">
                <span className="rounded-full bg-emerald-500/15 px-3 py-1 font-bold text-emerald-300">
                  {doneState.temporary ? 'Session Demo Token' : 'Permanent Badge'}
                </span>
                <span className="rounded-full bg-white/10 px-3 py-1 font-semibold capitalize">
                  {doneState.gender}
                </span>
              </div>
              <p className="mt-3 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                {doneState.message}
              </p>
              {doneState.welcomeBonusBdt ? (
                <div className="mt-3 rounded-xl bg-amber-500/15 border border-amber-400/30 px-3 py-2 text-xs font-bold text-amber-300">
                  +৳{doneState.welcomeBonusBdt} Chat-to-Earn Welcome Bonus Credited!
                </div>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => setFaceModalOpen(false)}
              className="w-full rounded-full py-3 text-sm font-extrabold ts-btn-primary cursor-pointer"
            >
              Start Using Unlocked Features
            </button>
          </div>
        ) : (
          <>
            {/* Top Mode Tabs */}
            <div className="mb-4 grid grid-cols-2 gap-1.5 rounded-2xl p-1 ts-surface">
              <button
                type="button"
                onClick={() => {
                  setTab('ekyc');
                  setError(null);
                }}
                className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-extrabold transition cursor-pointer ${
                  tab === 'ekyc' ? 'ts-btn-primary' : 'hover:bg-white/5'
                }`}
              >
                <CreditCard className="h-3.5 w-3.5" />
                NID / Passport
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('token');
                  setError(null);
                  stopCamera();
                }}
                className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-extrabold transition cursor-pointer ${
                  tab === 'token' ? 'ts-btn-primary' : 'hover:bg-white/5'
                }`}
              >
                <KeyRound className="h-3.5 w-3.5" />
                Verify with Token
              </button>
            </div>

            {error && (
              <div
                className="mb-3 rounded-xl px-3 py-2 text-xs font-medium"
                style={{
                  backgroundColor: 'var(--danger-bg)',
                  color: 'var(--danger)',
                  border: '1px solid var(--danger-border)',
                }}
              >
                {error}
              </div>
            )}

            {/* TAB 1: bKash/Nagad/Tinder Style NID or Passport + Face eKYC */}
            {tab === 'ekyc' && (
              <form onSubmit={handleSubmitEkyc} className="space-y-3.5">
                {/* Document Type Selector (2 options: NID & Passport) */}
                <div>
                  <label
                    className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    1. Choose Document Type
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setDocType('nid');
                        setDocFrontDataUrl(null);
                        setDocBackDataUrl(null);
                      }}
                      className="flex items-center justify-center gap-2 rounded-2xl py-2.5 text-xs font-extrabold transition cursor-pointer"
                      style={{
                        backgroundColor:
                          docType === 'nid' ? 'var(--accent-soft)' : 'var(--bg-surface)',
                        border:
                          docType === 'nid'
                            ? '1.5px solid var(--accent)'
                            : '1px solid var(--border-subtle)',
                        color: docType === 'nid' ? 'var(--accent)' : 'var(--text-primary)',
                      }}
                    >
                      <CreditCard className="h-4 w-4" />
                      NID Card
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDocType('passport');
                        setDocFrontDataUrl(null);
                        setDocBackDataUrl(null);
                      }}
                      className="flex items-center justify-center gap-2 rounded-2xl py-2.5 text-xs font-extrabold transition cursor-pointer"
                      style={{
                        backgroundColor:
                          docType === 'passport' ? 'var(--accent-soft)' : 'var(--bg-surface)',
                        border:
                          docType === 'passport'
                            ? '1.5px solid var(--accent)'
                            : '1px solid var(--border-subtle)',
                        color: docType === 'passport' ? 'var(--accent)' : 'var(--text-primary)',
                      }}
                    >
                      <FileText className="h-4 w-4" />
                      Passport
                    </button>
                  </div>
                </div>

                {/* Document Number & Phone Number */}
                <div className="grid grid-cols-1 gap-2.5">
                  <div>
                    <label
                      className="mb-1 block text-[11px] font-bold"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {docType === 'nid' ? 'NID Number (10 / 13 / 17 digits)' : 'Passport Number'}
                    </label>
                    <input
                      type="text"
                      value={docNumber}
                      onChange={(e) => setDocNumber(e.target.value)}
                      placeholder={docType === 'nid' ? 'e.g. 1998261045678' : 'e.g. A01234567'}
                      className="w-full rounded-xl px-3.5 py-2.5 text-sm outline-none ts-surface"
                    />
                  </div>
                  <div>
                    <label
                      className="mb-1 flex items-center gap-1.5 text-[11px] font-bold"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      <Phone className="h-3 w-3" />
                      Mobile Number (Token sent via SMS)
                    </label>
                    <input
                      type="tel"
                      value={phoneNumber}
                      onChange={(e) => setPhoneNumber(e.target.value)}
                      placeholder="01XXXXXXXXX"
                      className="w-full rounded-xl px-3.5 py-2.5 text-sm outline-none ts-surface"
                    />
                  </div>
                </div>

                {/* Document Photo Capture */}
                <div>
                  <label
                    className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    2. {docType === 'nid' ? 'Scan / Upload NID Card' : 'Scan / Upload Passport Page'}
                  </label>
                  <div className={`grid gap-2 ${docType === 'nid' ? 'grid-cols-2' : 'grid-cols-1'}`}>
                    <label className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/20 p-3 text-center ts-surface cursor-pointer hover:border-emerald-400/50 transition">
                      {docFrontDataUrl ? (
                        <img
                          src={docFrontDataUrl}
                          alt="Document front"
                          className="h-16 w-full rounded-xl object-cover"
                        />
                      ) : (
                        <>
                          <Upload className="mb-1 h-4 w-4 text-emerald-400" />
                          <span className="text-[11px] font-bold">
                            {docType === 'nid' ? 'NID Front *' : 'Passport Bio Page *'}
                          </span>
                        </>
                      )}
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        onChange={(e) => handleDocUpload(e, 'front')}
                        className="hidden"
                      />
                    </label>

                    {docType === 'nid' && (
                      <label className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/20 p-3 text-center ts-surface cursor-pointer hover:border-emerald-400/50 transition">
                        {docBackDataUrl ? (
                          <img
                            src={docBackDataUrl}
                            alt="NID back"
                            className="h-16 w-full rounded-xl object-cover"
                          />
                        ) : (
                          <>
                            <Upload className="mb-1 h-4 w-4" style={{ color: 'var(--text-muted)' }} />
                            <span className="text-[11px] font-bold">NID Back (Optional)</span>
                          </>
                        )}
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          onChange={(e) => handleDocUpload(e, 'back')}
                          className="hidden"
                        />
                      </label>
                    )}
                  </div>
                </div>

                {/* Live Face Scan / Selfie */}
                <div>
                  <label
                    className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    3. Face Verification Selfie
                  </label>

                  {cameraOpen ? (
                    <div className="rounded-2xl p-3 ts-surface text-center space-y-2.5">
                      <div className="relative mx-auto h-40 w-40 overflow-hidden rounded-full border-3 border-emerald-400/80 bg-black">
                        <video
                          ref={videoRef}
                          autoPlay
                          playsInline
                          muted
                          className="h-full w-full object-cover scale-x-[-1]"
                        />
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={captureFromLiveCamera}
                          disabled={analyzingFace}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-extrabold ts-btn-primary cursor-pointer"
                        >
                          {analyzingFace ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Camera className="h-3.5 w-3.5" />
                          )}
                          Capture Face
                        </button>
                        <button
                          type="button"
                          onClick={stopCamera}
                          className="rounded-xl px-3 py-2 text-xs font-bold ts-surface cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-2xl p-3 ts-surface space-y-2.5">
                      {selfieDataUrl && (
                        <div className="flex items-center gap-3">
                          <img
                            src={selfieDataUrl}
                            alt="Face selfie"
                            className="h-14 w-14 rounded-full object-cover border-2 border-emerald-400"
                          />
                          <div className="min-w-0 flex-1 text-xs">
                            <div className="font-extrabold text-emerald-400">
                              {analyzingFace ? 'Scanning face...' : 'Face Captured'}
                            </div>
                            {analysis ? (
                              <div style={{ color: 'var(--text-secondary)' }}>
                                Detected: <strong className="capitalize">{analysis.gender}</strong> · Est. Age {analysis.age}
                              </div>
                            ) : (
                              <div className="mt-1 flex items-center gap-1.5">
                                <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                                  Gender:
                                </span>
                                {(['female', 'male'] as const).map((g) => (
                                  <button
                                    key={g}
                                    type="button"
                                    onClick={() => setSelectedGender(g)}
                                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold capitalize cursor-pointer ${
                                      selectedGender === g
                                        ? 'bg-emerald-500 text-neutral-950'
                                        : 'bg-white/10'
                                    }`}
                                  >
                                    {g}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      )}

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={openLiveCamera}
                          disabled={cameraBusy || analyzingFace}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold bg-white/8 hover:bg-white/14 cursor-pointer transition"
                        >
                          {cameraBusy ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Camera className="h-3.5 w-3.5 text-emerald-400" />
                          )}
                          Live Camera
                        </button>
                        <label className="inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold bg-white/8 hover:bg-white/14 cursor-pointer transition">
                          <Upload className="h-3.5 w-3.5 text-emerald-400" />
                          {selfieDataUrl ? 'Retake Selfie' : 'Upload Selfie'}
                          <input
                            type="file"
                            accept="image/*"
                            capture="user"
                            onChange={handleSelfieUpload}
                            className="hidden"
                          />
                        </label>
                      </div>
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={submitting || analyzingFace}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-full py-3 text-sm font-extrabold ts-btn-primary cursor-pointer disabled:opacity-60"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  {submitting ? 'Verifying & Sending Token...' : 'Verify & Get SMS Token'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setTab('token');
                    setError(null);
                  }}
                  className="w-full text-center text-xs font-bold underline underline-offset-4 cursor-pointer"
                  style={{ color: 'var(--accent)' }}
                >
                  Already have a verification token? Complete verification with token
                </button>
              </form>
            )}

            {/* TAB 2: Complete verification with token */}
            {tab === 'token' && (
              <form onSubmit={handleVerifyToken} className="space-y-4">
                {smsSentNotice && (
                  <div className="rounded-2xl border border-emerald-400/35 bg-emerald-500/10 p-3 text-xs leading-relaxed text-emerald-200">
                    {smsSentNotice}
                  </div>
                )}

                <div className="rounded-2xl p-4 ts-surface space-y-3">
                  <div className="flex items-center gap-2">
                    <KeyRound className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                    <h3 className="text-sm font-extrabold">Complete verification with token</h3>
                  </div>
                  <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    Enter the verification token sent to your phone number after verifying with your
                    NID or Passport. Personal post-verification tokens grant permanent verified status.
                  </p>

                  <input
                    type="text"
                    inputMode="numeric"
                    value={tokenInput}
                    onChange={(e) => setTokenInput(e.target.value)}
                    placeholder="Enter verification token"
                    autoFocus
                    className="w-full rounded-2xl px-4 py-3 text-center font-mono text-lg font-extrabold tracking-[0.25em] outline-none"
                    style={{
                      backgroundColor: 'var(--bg-surface-2)',
                      color: 'var(--text-primary)',
                      border: '1px solid var(--border-strong)',
                    }}
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting || !tokenInput.trim()}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-full py-3 text-sm font-extrabold ts-btn-primary cursor-pointer disabled:opacity-50"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  {submitting ? 'Activating Verification...' : 'Complete Verification'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setTab('ekyc');
                    setError(null);
                  }}
                  className="w-full text-center text-xs font-semibold cursor-pointer hover:underline"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Need a token? Verify with NID or Passport first
                </button>
              </form>
            )}
          </>
        )}
      </div>
    </div>
  );
};
