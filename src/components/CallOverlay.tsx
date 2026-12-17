import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Phone, PhoneOff, Video, VideoOff, Sparkles } from 'lucide-react';
import { getSocket } from '../lib/socket';
import type { ActiveCallState } from '../types';

interface CallOverlayProps {
  call: ActiveCallState | null;
  peerLabel: string;
  onAccept: () => void;
  onDecline: () => void;
  onEnd: () => void;
  onUpgradeToVideo: () => void;
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

export const CallOverlay: React.FC<CallOverlayProps> = ({
  call,
  peerLabel,
  onAccept,
  onDecline,
  onEnd,
  onUpgradeToVideo,
}) => {
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);

  const [muted, setMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [mediaNotice, setMediaNotice] = useState<string | null>(null);

  const stopMedia = () => {
    if (pcRef.current) {
      pcRef.current.close();
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
  };

  useEffect(() => {
    if (!call || call.status !== 'active') {
      setElapsed(0);
      return;
    }
    const timer = window.setInterval(() => {
      setElapsed((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [call?.callId, call?.status]);

  useEffect(() => {
    if (!call || call.status !== 'active') {
      stopMedia();
      return;
    }

    let cancelled = false;
    const socket = getSocket();

    const setupWebRTC = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: call.callType === 'video',
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        localStreamRef.current = stream;
        if (localVideoRef.current && call.callType === 'video') {
          localVideoRef.current.srcObject = stream;
        }

        if (call.isDemo) {
          setMediaNotice('Demo Stranger call connected (local mic/camera preview active)');
          return;
        }

        const pc = new RTCPeerConnection(RTC_CONFIG);
        pcRef.current = pc;

        stream.getTracks().forEach((track) => pc.addTrack(track, stream));

        pc.ontrack = (event) => {
          const [remoteStream] = event.streams;
          if (!remoteStream) return;
          if (remoteVideoRef.current && call.callType === 'video') {
            remoteVideoRef.current.srcObject = remoteStream;
          }
          if (remoteAudioRef.current) {
            remoteAudioRef.current.srcObject = remoteStream;
            remoteAudioRef.current.play().catch(() => {});
          }
        };

        pc.onicecandidate = (event) => {
          if (event.candidate) {
            socket.emit('call:ice', { callId: call.callId, candidate: event.candidate });
          }
        };

        if (call.direction === 'outgoing') {
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          socket.emit('call:offer', { callId: call.callId, sdp: offer });
        }
      } catch {
        setMediaNotice('Microphone/Camera unavailable — running encrypted signaling session');
      }
    };

    const onOffer = async ({ callId, sdp }: { callId: string; sdp: RTCSessionDescriptionInit }) => {
      if (callId !== call.callId || !pcRef.current) return;
      await pcRef.current.setRemoteDescription(new RTCSessionDescription(sdp));
      const answer = await pcRef.current.createAnswer();
      await pcRef.current.setLocalDescription(answer);
      socket.emit('call:answer', { callId, sdp: answer });
    };

    const onAnswer = async ({ callId, sdp }: { callId: string; sdp: RTCSessionDescriptionInit }) => {
      if (callId !== call.callId || !pcRef.current) return;
      await pcRef.current.setRemoteDescription(new RTCSessionDescription(sdp));
    };

    const onIce = async ({ callId, candidate }: { callId: string; candidate: RTCIceCandidateInit }) => {
      if (callId !== call.callId || !pcRef.current || !candidate) return;
      try {
        await pcRef.current.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {
        // ignore stale ICE
      }
    };

    socket.on('call:offer', onOffer);
    socket.on('call:answer', onAnswer);
    socket.on('call:ice', onIce);

    setupWebRTC();

    return () => {
      cancelled = true;
      socket.off('call:offer', onOffer);
      socket.off('call:answer', onAnswer);
      socket.off('call:ice', onIce);
      stopMedia();
    };
  }, [call?.callId, call?.status, call?.callType]);

  if (!call) return null;

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    localStreamRef.current?.getAudioTracks().forEach((t) => (t.enabled = !next));
  };

  const toggleCam = () => {
    const next = !camOff;
    setCamOff(next);
    localStreamRef.current?.getVideoTracks().forEach((t) => (t.enabled = !next));
  };

  const mins = Math.floor(elapsed / 60);
  const secs = elapsed % 60;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
      <audio ref={remoteAudioRef} autoPlay />
      <div className="relative w-full max-w-lg overflow-hidden rounded-3xl p-6 ts-card">
        {call.callType === 'video' && call.status === 'active' ? (
          <div className="relative mb-5 h-72 w-full overflow-hidden rounded-2xl bg-black/70">
            <video ref={remoteVideoRef} autoPlay playsInline className="h-full w-full object-cover" />
            {call.isDemo && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-br from-emerald-950/90 to-slate-900/90 text-center p-4">
                <Sparkles className="mb-2 h-8 w-8 text-emerald-400" />
                <div className="text-sm font-bold">{peerLabel}</div>
                <div className="text-xs text-emerald-300/80">Live HD Video Call Active</div>
              </div>
            )}
            <video
              ref={localVideoRef}
              autoPlay
              playsInline
              muted
              className="absolute bottom-3 right-3 h-24 w-32 rounded-xl border-2 border-emerald-400/60 bg-black object-cover scale-x-[-1]"
            />
          </div>
        ) : (
          <div className="py-8 text-center">
            <div className="relative mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-300">
              {call.status === 'ringing' && (
                <span className="pulse-ring absolute inset-0 rounded-full border-2 border-emerald-400" />
              )}
              {call.callType === 'video' ? <Video className="h-8 w-8" /> : <Phone className="h-8 w-8" />}
            </div>
            <h3 className="text-lg font-extrabold">{peerLabel}</h3>
            <p className="mt-1 text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              {call.status === 'ringing'
                ? call.direction === 'incoming'
                  ? `Incoming ${call.callType} call...`
                  : `Calling (${call.callType})...`
                : `Connected · ${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`}
            </p>
          </div>
        )}

        {mediaNotice && (
          <div className="mb-4 rounded-xl bg-white/5 px-3 py-2 text-center text-[11px]" style={{ color: 'var(--text-secondary)' }}>
            {mediaNotice}
          </div>
        )}

        {/* Controls */}
        <div className="flex items-center justify-center gap-3">
          {call.status === 'ringing' && call.direction === 'incoming' ? (
            <>
              <button
                type="button"
                onClick={onDecline}
                className="inline-flex h-12 items-center gap-2 rounded-full bg-red-500 px-5 text-sm font-bold text-white cursor-pointer hover:bg-red-400"
              >
                <PhoneOff className="h-4 w-4" />
                Decline
              </button>
              <button
                type="button"
                onClick={onAccept}
                className="inline-flex h-12 items-center gap-2 rounded-full bg-emerald-500 px-6 text-sm font-bold text-emerald-950 cursor-pointer hover:bg-emerald-400"
              >
                <Phone className="h-4 w-4" />
                Accept
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={toggleMute}
                className={`flex h-12 w-12 items-center justify-center rounded-full cursor-pointer ${
                  muted ? 'bg-red-500/20 text-red-300' : 'ts-surface'
                }`}
                title={muted ? 'Unmute' : 'Mute'}
              >
                {muted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
              </button>

              {call.callType === 'video' ? (
                <button
                  type="button"
                  onClick={toggleCam}
                  className={`flex h-12 w-12 items-center justify-center rounded-full cursor-pointer ${
                    camOff ? 'bg-red-500/20 text-red-300' : 'ts-surface'
                  }`}
                  title={camOff ? 'Turn camera on' : 'Turn camera off'}
                >
                  {camOff ? <VideoOff className="h-5 w-5" /> : <Video className="h-5 w-5" />}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onUpgradeToVideo}
                  className="flex h-12 w-12 items-center justify-center rounded-full ts-surface cursor-pointer"
                  title="Switch to Video"
                >
                  <Video className="h-5 w-5" />
                </button>
              )}

              <button
                type="button"
                onClick={onEnd}
                className="inline-flex h-12 items-center gap-2 rounded-full bg-red-500 px-6 text-sm font-bold text-white cursor-pointer hover:bg-red-400"
              >
                <PhoneOff className="h-4 w-4" />
                End
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
