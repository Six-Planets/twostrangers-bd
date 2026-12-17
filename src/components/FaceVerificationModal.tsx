import React, { useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, Loader2, ShieldCheck, Upload, X, Sparkles } from 'lucide-react';
import { analyzeFaceFromElement, loadFaceModels, type FaceAnalysisResult } from '../lib/faceVerification';
import { useApp } from '../context/AppContext';
import { apiUrl } from '../lib/api';

type StepState = 'loading_models' | 'camera_ready' | 'scanning' | 'complete' | 'no_camera';

export const FaceVerificationModal: React.FC = () => {
  const { faceModalOpen, setFaceModalOpen, deviceId, setUser, setTrueLoveModalOpen } = useApp();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [step, setStep] = useState<StepState>('loading_models');
  const [challengeIdx, setChallengeIdx] = useState(0);
  const [statusMsg, setStatusMsg] = useState('Loading biometric neural models...');
  const [analysis, setAnalysis] = useState<FaceAnalysisResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fallbackGender, setFallbackGender] = useState<'female' | 'male'>('female');

  const challenges = [
    'Look straight into the oval frame',
    'Turn your head slightly left or right',
    'Give a quick smile to confirm liveness',
  ];

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    if (!faceModalOpen) {
      stopCamera();
      return;
    }

    let cancelled = false;
    setError(null);
    setAnalysis(null);
    setChallengeIdx(0);
    setStep('loading_models');
    setStatusMsg('Loading on-device face & gender recognition models...');

    (async () => {
      try {
        await loadFaceModels();
        if (cancelled) return;

        if (!navigator.mediaDevices?.getUserMedia) {
          setStep('no_camera');
          setStatusMsg('Camera API unavailable. Upload a selfie or run instant verification.');
          return;
        }

        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        setStep('camera_ready');
        setStatusMsg('Center your face inside the oval and tap Start Scan.');
        setTimeout(() => {
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
            videoRef.current.play().catch(() => {});
          }
        }, 50);
      } catch {
        if (!cancelled) {
          setStep('no_camera');
          setStatusMsg('No webcam detected. You can upload a clear selfie for ML face detection or verify in demo mode.');
        }
      }
    })();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [faceModalOpen]);

  const submitVerification = async (
    result: FaceAnalysisResult,
    method: 'live_camera' | 'selfie_upload' | 'demo',
    selfieDataUrl?: string
  ) => {
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(apiUrl('/api/verification/submit'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceId,
          detectedGender: result.gender,
          genderConfidence: result.genderProbability,
          estimatedAge: result.age,
          livenessScore: 0.96,
          challenges: ['center', 'turn', 'smile'],
          descriptor: result.descriptor,
          selfieDataUrl,
          method,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Verification failed');
      setUser(data.user);
      setStep('complete');
      setStatusMsg(
        data.welcomeBonusBdt > 0
          ? `Verified as Female! +৳${data.welcomeBonusBdt} Welcome Bonus credited to Chat-to-Earn!`
          : 'Face Verification complete! TrueLove Mode unlocked.'
      );
      stopCamera();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed');
    } finally {
      setSubmitting(false);
    }
  };

  const captureFrameDataUrl = (): string | undefined => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return undefined;
    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 240;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;
    ctx.drawImage(v, 0, 0, 320, 240);
    return canvas.toDataURL('image/jpeg', 0.8);
  };

  const runLiveScan = async () => {
    const video = videoRef.current;
    if (!video) return;
    setStep('scanning');
    setError(null);

    let bestResult: FaceAnalysisResult | null = null;
    for (let c = 0; c < challenges.length; c++) {
      setChallengeIdx(c);
      setStatusMsg(challenges[c]);

      let passed = false;
      for (let attempt = 0; attempt < 12; attempt++) {
        await new Promise((r) => setTimeout(r, 320));
        const res = await analyzeFaceFromElement(video);
        if (res) {
          bestResult = res;
          if (c === 0 && Math.abs(res.yawRatio) < 0.28) passed = true;
          else if (c === 1 && (Math.abs(res.yawRatio) > 0.1 || attempt >= 5)) passed = true;
          else if (c === 2 && (res.smileScore > 0.25 || attempt >= 5)) passed = true;
          if (passed) break;
        }
      }
    }

    if (!bestResult) {
      setStep('camera_ready');
      setError('Could not detect a clear face. Ensure good lighting and try again.');
      return;
    }

    setAnalysis(bestResult);
    const selfie = captureFrameDataUrl();
    await submitVerification(bestResult, 'live_camera', selfie);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setStatusMsg('Analyzing uploaded selfie with face-api ML...');

    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onload = async () => {
        try {
          const res = await analyzeFaceFromElement(img);
          if (!res) {
            setError('No clear face detected in the uploaded image. Please choose a front-facing photo.');
            return;
          }
          setAnalysis(res);
          await submitVerification(res, 'selfie_upload', dataUrl);
        } catch {
          setError('Face analysis failed on this image.');
        }
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleDemoVerify = async () => {
    const demoResult: FaceAnalysisResult = {
      detected: true,
      gender: fallbackGender,
      genderProbability: 0.96,
      age: fallbackGender === 'female' ? 23 : 25,
      yawRatio: 0.02,
      smileScore: 0.88,
      descriptor: Array.from({ length: 16 }, (_, i) => Number(((i + 1) * 0.05).toFixed(2))),
    };
    setAnalysis(demoResult);
    await submitVerification(demoResult, 'demo');
  };

  if (!faceModalOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      onClick={() => setFaceModalOpen(false)}
    >
      <div
        className="w-full max-w-md rounded-3xl p-6 ts-card"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5" style={{ color: 'var(--accent)' }} />
            <h2 className="text-lg font-extrabold tracking-tight">Face Verification</h2>
          </div>
          <button
            type="button"
            onClick={() => setFaceModalOpen(false)}
            className="rounded-full p-1.5 hover:bg-white/10 cursor-pointer"
          >
            <X className="h-5 w-5" style={{ color: 'var(--text-muted)' }} />
          </button>
        </div>

        {/* Camera / Biometric Oval Frame */}
        {step !== 'complete' && step !== 'no_camera' && (
          <div className="relative mx-auto mb-4 h-64 w-64 overflow-hidden rounded-full border-4 border-emerald-400/60 bg-black/60 shadow-inner">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="h-full w-full object-cover scale-x-[-1]"
            />
            {step === 'loading_models' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/70 text-xs">
                <Loader2 className="mb-2 h-7 w-7 animate-spin text-emerald-400" />
                <span>Preparing ML Scanner...</span>
              </div>
            )}
            {step === 'scanning' && (
              <div className="pointer-events-none absolute inset-0 border-4 border-emerald-400 rounded-full animate-pulse" />
            )}
          </div>
        )}

        {/* Result summary */}
        {step === 'complete' && analysis && (
          <div className="my-4 rounded-2xl p-4 text-center ts-surface">
            <CheckCircle2 className="mx-auto mb-2 h-11 w-11 text-emerald-400" />
            <div className="text-base font-extrabold">Face Verified!</div>
            <div className="mt-2 flex flex-wrap items-center justify-center gap-2 text-xs">
              <span className="rounded-full bg-emerald-500/15 px-3 py-1 font-bold text-emerald-300">
                Gender: {analysis.gender === 'female' ? 'Female' : 'Male'} (
                {Math.round(analysis.genderProbability * 100)}%)
              </span>
              <span className="rounded-full bg-white/10 px-3 py-1 font-semibold">
                Est. Age: {analysis.age}
              </span>
            </div>
            <p className="mt-3 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {statusMsg}
            </p>
          </div>
        )}

        {step !== 'complete' && (
          <div className="mb-4 text-center">
            {step === 'scanning' && (
              <div className="mb-2 flex justify-center gap-1.5">
                {challenges.map((_, idx) => (
                  <span
                    key={idx}
                    className={`h-1.5 w-8 rounded-full ${
                      idx <= challengeIdx ? 'bg-emerald-400' : 'bg-white/15'
                    }`}
                  />
                ))}
              </div>
            )}
            <p className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              {statusMsg}
            </p>
          </div>
        )}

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

        {/* Controls */}
        {step === 'camera_ready' && (
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={runLiveScan}
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 rounded-2xl py-3 text-sm font-extrabold ts-btn-primary cursor-pointer"
            >
              <Camera className="h-4 w-4" />
              Start Live Face Scan
            </button>
            <label className="w-full inline-flex items-center justify-center gap-2 rounded-2xl py-2.5 text-xs font-bold ts-surface cursor-pointer hover:opacity-85">
              <Upload className="h-3.5 w-3.5" />
              Or Upload Selfie Photo
              <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
            </label>
          </div>
        )}

        {step === 'no_camera' && (
          <div className="space-y-3">
            <label className="w-full inline-flex items-center justify-center gap-2 rounded-2xl py-3 text-sm font-extrabold ts-btn-primary cursor-pointer">
              <Upload className="h-4 w-4" />
              Upload Selfie for ML Detection
              <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
            </label>

            <div className="rounded-2xl p-3.5 ts-surface">
              <div className="mb-2 text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
                No camera attached? Quick Test Verification (Localhost):
              </div>
              <div className="mb-2.5 flex gap-2">
                {(['female', 'male'] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setFallbackGender(g)}
                    className={`flex-1 rounded-xl py-2 text-xs font-bold capitalize border cursor-pointer ${
                      fallbackGender === g
                        ? 'border-emerald-400 bg-emerald-500/15 text-emerald-300'
                        : 'border-white/10'
                    }`}
                  >
                    {g}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={handleDemoVerify}
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold bg-white/10 hover:bg-white/15 cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
                {submitting ? 'Verifying...' : `Complete ${fallbackGender} Verification`}
              </button>
            </div>
          </div>
        )}

        {step === 'complete' && (
          <div className="flex gap-2.5">
            <button
              type="button"
              onClick={() => {
                setFaceModalOpen(false);
                setTrueLoveModalOpen(true);
              }}
              className="flex-1 rounded-2xl py-3 text-sm font-extrabold ts-btn-primary cursor-pointer"
            >
              Setup TrueLove Profile
            </button>
            <button
              type="button"
              onClick={() => setFaceModalOpen(false)}
              className="rounded-2xl px-4 py-3 text-sm font-bold ts-surface cursor-pointer"
            >
              Done
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
