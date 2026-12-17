import React, { useEffect, useRef, useState } from 'react';
import { Mic, Send, Trash2, Loader2 } from 'lucide-react';
import { apiUrl } from '../lib/api';

interface VoiceRecorderProps {
  onSendVoice: (payload: { audioUrl: string; durationSec: number; waveform: number[] }) => void;
  disabled?: boolean;
}

export const VoiceRecorder: React.FC<VoiceRecorderProps> = ({ onSendVoice, disabled }) => {
  const [recording, setRecording] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [bars, setBars] = useState<number[]>(Array(18).fill(20));
  const [error, setError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const startMsRef = useRef<number>(0);
  const waveformHistoryRef = useRef<number[]>([]);
  const cancelledRef = useRef(false);

  const cleanup = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => cleanup, []);

  const uploadBlob = async (blob: Blob, durationSec: number, waveform: number[]) => {
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('audio', blob, `voice-${Date.now()}.webm`);
      const res = await fetch(apiUrl('/api/uploads/voice'), { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Voice upload failed');
      onSendVoice({
        audioUrl: data.audioUrl,
        durationSec: Math.max(1, Math.round(durationSec)),
        waveform,
      });
    } catch {
      setError('Could not upload voice note');
      setTimeout(() => setError(null), 2500);
    } finally {
      setUploading(false);
    }
  };

  const startRecording = async () => {
    if (disabled || recording || uploading) return;
    setError(null);
    cancelledRef.current = false;
    waveformHistoryRef.current = [];
    chunksRef.current = [];

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        const dur = (Date.now() - startMsRef.current) / 1000;
        cleanup();
        setRecording(false);
        if (cancelledRef.current || chunksRef.current.length === 0) return;
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        const wave =
          waveformHistoryRef.current.length > 0
            ? waveformHistoryRef.current.slice(-28)
            : Array.from({ length: 24 }, () => Math.floor(25 + Math.random() * 65));
        await uploadBlob(blob, dur, wave);
      };

      startMsRef.current = Date.now();
      recorder.start(150);
      setRecording(true);
      setElapsedSec(0);

      timerRef.current = window.setInterval(() => {
        const sec = Math.floor((Date.now() - startMsRef.current) / 1000);
        setElapsedSec(sec);
        const level = Math.floor(22 + Math.random() * 75);
        waveformHistoryRef.current.push(level);
        setBars((prev) => [...prev.slice(1), level]);
        if (sec >= 60) {
          recorder.stop();
        }
      }, 220);
    } catch {
      setError('Microphone permission unavailable');
      setTimeout(() => setError(null), 2500);
    }
  };

  const stopAndSend = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      cancelledRef.current = false;
      mediaRecorderRef.current.stop();
    }
  };

  const cancelRecording = () => {
    cancelledRef.current = true;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    } else {
      cleanup();
      setRecording(false);
    }
  };

  if (recording) {
    return (
      <div className="flex items-center gap-2 rounded-full border border-red-400/40 bg-red-500/10 px-3 py-1.5">
        <span className="h-2 w-2 rounded-full bg-red-500 animate-pulse" />
        <span className="text-xs font-mono font-bold text-red-300">
          0:{String(elapsedSec).padStart(2, '0')}
        </span>
        <div className="hidden sm:flex items-center gap-0.5 h-4">
          {bars.map((h, i) => (
            <span
              key={i}
              className="w-0.5 rounded-full bg-emerald-400/80 transition-all"
              style={{ height: `${Math.max(20, h)}%` }}
            />
          ))}
        </div>
        <button
          type="button"
          onClick={cancelRecording}
          className="rounded-full p-1 text-red-300 hover:bg-red-500/20 cursor-pointer"
          title="Cancel voice note"
        >
          <Trash2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={stopAndSend}
          className="inline-flex h-7 w-7 items-center justify-center rounded-full ts-btn-primary cursor-pointer"
          title="Send voice note"
        >
          <Send className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div className="relative flex items-center">
      {error && (
        <div className="absolute bottom-11 right-0 whitespace-nowrap rounded-lg bg-red-950 px-2.5 py-1 text-[11px] text-red-200 border border-red-400/30">
          {error}
        </div>
      )}
      <button
        type="button"
        onClick={startRecording}
        disabled={disabled || uploading}
        title="Record voice message"
        className="inline-flex h-10 w-10 items-center justify-center rounded-full ts-surface transition hover:opacity-85 disabled:opacity-40 cursor-pointer"
      >
        {uploading ? (
          <Loader2 className="h-4 w-4 animate-spin" style={{ color: 'var(--accent)' }} />
        ) : (
          <Mic className="h-4 w-4" style={{ color: 'var(--text-secondary)' }} />
        )}
      </button>
    </div>
  );
};
