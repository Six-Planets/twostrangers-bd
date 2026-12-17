import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { mediaUrl } from '../lib/api';

interface VoiceMessageBubbleProps {
  audioUrl: string;
  durationSec?: number;
  waveform?: number[];
  isSelf: boolean;
}

export const VoiceMessageBubble: React.FC<VoiceMessageBubbleProps> = ({
  audioUrl,
  durationSec = 3,
  waveform = [],
  isSelf,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [rate, setRate] = useState<1 | 1.5 | 2>(1);
  const [currentSec, setCurrentSec] = useState(0);

  const bars =
    waveform.length > 0
      ? waveform.slice(0, 24)
      : [28, 45, 70, 55, 85, 60, 40, 75, 90, 50, 35, 65, 80, 45, 55, 72, 48, 36, 62, 74, 42, 30, 52, 40];

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onTime = () => {
      const dur = audio.duration || durationSec || 1;
      setCurrentSec(Math.floor(audio.currentTime));
      setProgress(Math.min(1, audio.currentTime / dur));
    };
    const onEnd = () => {
      setPlaying(false);
      setProgress(0);
      setCurrentSec(0);
    };
    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('ended', onEnd);
    return () => {
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('ended', onEnd);
    };
  }, [durationSec]);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (playing) {
      audio.pause();
      setPlaying(false);
    } else {
      audio.playbackRate = rate;
      audio.play().catch(() => {});
      setPlaying(true);
    }
  };

  const cycleRate = () => {
    const next = rate === 1 ? 1.5 : rate === 1.5 ? 2 : 1;
    setRate(next);
    if (audioRef.current) audioRef.current.playbackRate = next;
  };

  const displaySec = playing ? currentSec : Math.max(1, Math.round(durationSec));

  return (
    <div className="flex items-center gap-2.5 min-w-[205px] max-w-[260px]">
      <audio ref={audioRef} src={mediaUrl(audioUrl)} preload="metadata" />
      <button
        type="button"
        onClick={togglePlay}
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full cursor-pointer"
        style={{
          backgroundColor: isSelf ? 'rgba(255,255,255,0.2)' : 'var(--accent-soft)',
          color: isSelf ? '#FFFFFF' : 'var(--accent)',
        }}
      >
        {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 ml-0.5" />}
      </button>

      <div className="flex-1">
        <div className="flex items-center gap-[2px] h-6">
          {bars.map((val, i) => {
            const active = i / bars.length <= progress;
            return (
              <span
                key={i}
                className="w-[3px] rounded-full transition-colors"
                style={{
                  height: `${Math.max(22, Math.min(100, val))}%`,
                  backgroundColor: active
                    ? isSelf
                      ? '#FFFFFF'
                      : 'var(--accent)'
                    : isSelf
                      ? 'rgba(255,255,255,0.35)'
                      : 'var(--border-strong)',
                }}
              />
            );
          })}
        </div>
        <div className="mt-0.5 flex items-center justify-between text-[10px] opacity-80">
          <span>0:{String(displaySec).padStart(2, '0')}</span>
          <button type="button" onClick={cycleRate} className="font-bold hover:underline cursor-pointer">
            {rate}x
          </button>
        </div>
      </div>
    </div>
  );
};
