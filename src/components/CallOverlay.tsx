import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Phone, PhoneOff, Video, VideoOff, RefreshCw } from 'lucide-react';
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
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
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
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const pendingOfferRef = useRef<RTCSessionDescriptionInit | null>(null);

  const [muted, setMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [elapsed, setElapsed] = useState(0);
  const [connState, setConnState] = useState<string>('Connecting...');
  const [mediaNotice, setMediaNotice] = useState<string | null>(null);

  const stopMedia = () => {
    pendingIceRef.current = [];
    pendingOfferRef.current = null;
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
      setConnState('Connecting...');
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

    const flushPendingIce = async (pc: RTCPeerConnection) => {
      while (pendingIceRef.current.length > 0) {
        const cand = pendingIceRef.current.shift();
        if (cand) {
          try {
            await pc.addIceCandidate(new RTCIceCandidate(cand));
          } catch {
            // ignore invalid ice
          }
        }
      }
    };

    const handleOfferSdp = async (pc: RTCPeerConnection, sdp: RTCSessionDescriptionInit) => {
      await pc.setRemoteDescription(new RTCSessionDescription(sdp));
      await flushPendingIce(pc);
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      socket.emit('call:answer', { callId: call.callId, sdp: answer });
    };

    const onOffer = async ({ callId, sdp }: { callId: string; sdp: RTCSessionDescriptionInit }) => {
      if (callId !== call.callId) return;
      if (!pcRef.current) {
        pendingOfferRef.current = sdp;
        return;
      }
      await handleOfferSdp(pcRef.current, sdp);
    };

    const onAnswer = async ({ callId, sdp }: { callId: string; sdp: RTCSessionDescriptionInit }) => {
      if (callId !== call.callId || !pcRef.current) return;
      await pcRef.current.setRemoteDescription(new RTCSessionDescription(sdp));
      await flushPendingIce(pcRef.current);
    };

    const onIce = async ({ callId, candidate }: { callId: string; candidate: RTCIceCandidateInit }) => {
      if (callId !== call.callId || !candidate) return;
      if (!pcRef.current || !pcRef.current.remoteDescription) {
        pendingIceRef.current.push(candidate);
        return;
      }
      try {
        await pcRef.current.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {
        // ignore stale ICE
      }
    };

    socket.on('call:offer', onOffer);
    socket.on('call:answer', onAnswer);
    socket.on('call:ice', onIce);

    const setupWebRTC = async () => {
      let stream: MediaStream | null = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: call.callType === 'video' ? { facingMode } : false,
        });
      } catch {
        // Fallback to audio-only if camera isn't attached on video call
        if (call.callType === 'video') {
          try {
            stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
            setMediaNotice('Camera unavailable — audio connected');
          } catch {
            setMediaNotice('Microphone permission blocked — check browser permissions');
          }
        } else {
          setMediaNotice('Microphone permission blocked — check browser permissions');
        }
      }

      if (cancelled) {
        stream?.getTracks().forEach((t) => t.stop());
        return;
      }

      if (stream) {
        localStreamRef.current = stream;
        if (localVideoRef.current && stream.getVideoTracks().length > 0) {
          localVideoRef.current.srcObject = stream;
        }
      }

      const pc = new RTCPeerConnection(RTC_CONFIG);
      pcRef.current = pc;

      if (stream) {
        stream.getTracks().forEach((track) => pc.addTrack(track, stream!));
      } else {
        pc.addTransceiver('audio', { direction: 'recvonly' });
        if (call.callType === 'video') {
          pc.addTransceiver('video', { direction: 'recvonly' });
        }
      }

      pc.ontrack = (event) => {
        const [remoteStream] = event.streams;
        if (!remoteStream) return;
        if (remoteVideoRef.current && remoteStream.getVideoTracks().length > 0) {
          remoteVideoRef.current.srcObject = remoteStream;
        }
        if (remoteAudioRef.current) {
          remoteAudioRef.current.srcObject = remoteStream;
          remoteAudioRef.current.play().catch(() => {});
        }
      };

      pc.oniceconnectionstatechange = () => {
        const state = pc.iceConnectionState;
        if (state === 'connected' || state === 'completed') setConnState('Connected');
        else if (state === 'checking') setConnState('Connecting...');
        else if (state === 'disconnected' || state === 'failed') setConnState('Reconnecting...');
      };

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          socket.emit('call:ice', { callId: call.callId, candidate: event.candidate });
        }
      };

      if (pendingOfferRef.current) {
        const offer = pendingOfferRef.current;
        pendingOfferRef.current = null;
        await handleOfferSdp(pc, offer);
      } else if (call.direction === 'outgoing') {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        socket.emit('call:offer', { callId: call.callId, sdp: offer });
      }
    };

    setupWebRTC();

    return () => {
      cancelled = true;
      socket.off('call:offer', onOffer);
      socket.off('call:answer', onAnswer);
      socket.off('call:ice', onIce);
      stopMedia();
    };
  }, [call?.callId, call?.status]);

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

  const flipCamera = async () => {
    const nextMode = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(nextMode);
    if (!pcRef.current) return;
    try {
      const vidStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: nextMode } });
      const newTrack = vidStream.getVideoTracks()[0];
      const sender = pcRef.current.getSenders().find((s) => s.track?.kind === 'video');
      if (sender && newTrack) {
        await sender.replaceTrack(newTrack);
        localStreamRef.current?.getVideoTracks().forEach((t) => {
          t.stop();
          localStreamRef.current?.removeTrack(t);
        });
        localStreamRef.current?.addTrack(newTrack);
        if (localVideoRef.current && localStreamRef.current) {
          localVideoRef.current.srcObject = localStreamRef.current;
        }
      }
    } catch {
      // ignore on single-cam desktop
    }
  };

  const handleUpgrade = async () => {
    onUpgradeToVideo();
    if (!pcRef.current) return;
    try {
      const vidStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode } });
      const videoTrack = vidStream.getVideoTracks()[0];
      if (videoTrack) {
        if (!localStreamRef.current) localStreamRef.current = new MediaStream();
        localStreamRef.current.addTrack(videoTrack);
        pcRef.current.addTrack(videoTrack, localStreamRef.current);
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = localStreamRef.current;
        }
        const offer = await pcRef.current.createOffer();
        await pcRef.current.setLocalDescription(offer);
        getSocket().emit('call:offer', { callId: call.callId, sdp: offer });
      }
    } catch {
      setMediaNotice('Camera unavailable for video upgrade');
    }
  };

  const mins = Math.floor(elapsed / 60);
  const secs = elapsed % 60;

  return (
    <div className="fixed inset-0 z-[75] flex items-center justify-center bg-black/80 p-4">
      <audio ref={remoteAudioRef} autoPlay />
      <div className="relative w-full max-w-lg overflow-hidden rounded-3xl p-6 ts-card">
        {call.callType === 'video' && call.status === 'active' ? (
          <div className="relative mb-5 h-72 sm:h-80 w-full overflow-hidden rounded-2xl bg-black">
            <video ref={remoteVideoRef} autoPlay playsInline className="h-full w-full object-cover" />
            <div className="absolute top-3 left-3 rounded-full bg-black/60 px-3 py-1 text-[11px] font-bold text-white">
              {connState} · {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
            </div>
            <video
              ref={localVideoRef}
              autoPlay
              playsInline
              muted
              className="absolute bottom-3 right-3 h-24 w-32 rounded-xl border-2 border-emerald-400/70 bg-black object-cover scale-x-[-1]"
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
                : `${connState} · ${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`}
            </p>
          </div>
        )}

        {mediaNotice && (
          <div
            className="mb-4 rounded-xl bg-white/5 px-3 py-2 text-center text-[11px]"
            style={{ color: 'var(--text-secondary)' }}
          >
            {mediaNotice}
          </div>
        )}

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
                <>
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
                  <button
                    type="button"
                    onClick={flipCamera}
                    className="flex h-12 w-12 items-center justify-center rounded-full ts-surface cursor-pointer"
                    title="Switch camera"
                  >
                    <RefreshCw className="h-4 w-4" />
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={handleUpgrade}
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
