import { v4 as uuidv4 } from 'uuid';

const DEVICE_ID_KEY = 'ts_device_id_v2';
const THEME_KEY = 'ts_theme_mode';
const SOUND_KEY = 'ts_sound_enabled';
const FRIEND_NAMES_KEY = 'ts_friend_names';

export function getOrCreateDeviceId(): string {
  let id = localStorage.getItem(DEVICE_ID_KEY);
  if (!id) {
    id = 'dev-' + uuidv4();
    localStorage.setItem(DEVICE_ID_KEY, id);
  }
  return id;
}

export function getSavedTheme(): 'dark' | 'light' {
  const v = localStorage.getItem(THEME_KEY);
  return v === 'light' ? 'light' : 'dark';
}

export function saveTheme(theme: 'dark' | 'light') {
  localStorage.setItem(THEME_KEY, theme);
}

export function getSoundEnabled(): boolean {
  const v = localStorage.getItem(SOUND_KEY);
  return v !== 'false';
}

export function setSoundEnabled(enabled: boolean) {
  localStorage.setItem(SOUND_KEY, enabled ? 'true' : 'false');
}

export function getLocalFriendNames(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(FRIEND_NAMES_KEY) || '{}');
  } catch {
    return {};
  }
}

export function saveLocalFriendName(friendCode: string, name: string) {
  const map = getLocalFriendNames();
  map[friendCode] = name;
  localStorage.setItem(FRIEND_NAMES_KEY, JSON.stringify(map));
}

export function removeLocalFriendName(friendCode: string) {
  const map = getLocalFriendNames();
  delete map[friendCode];
  localStorage.setItem(FRIEND_NAMES_KEY, JSON.stringify(map));
}

let audioCtx: AudioContext | null = null;
function getAudioCtx() {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  return audioCtx;
}

export function playChime(kind: 'message' | 'match' | 'ring' | 'earn' = 'message') {
  if (!getSoundEnabled()) return;
  try {
    const ctx = getAudioCtx();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    const now = ctx.currentTime;
    if (kind === 'match') {
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.setValueAtTime(659.25, now + 0.08);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.start(now);
      osc.stop(now + 0.26);
    } else if (kind === 'earn') {
      osc.frequency.setValueAtTime(784, now);
      osc.frequency.setValueAtTime(1046.5, now + 0.07);
      gain.gain.setValueAtTime(0.045, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.start(now);
      osc.stop(now + 0.23);
    } else if (kind === 'ring') {
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.setValueAtTime(554.37, now + 0.14);
      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      osc.start(now);
      osc.stop(now + 0.36);
    } else {
      osc.frequency.setValueAtTime(620, now);
      gain.gain.setValueAtTime(0.04, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.start(now);
      osc.stop(now + 0.13);
    }
  } catch {
    // Ignore audio context autoplay errors
  }
}

export function countryFlag(code: string | undefined | null): string {
  if (!code || code.length !== 2) return '🌍';
  const upper = code.toUpperCase();
  const points = [...upper].map((c) => 127397 + c.charCodeAt(0));
  return String.fromCodePoint(...points);
}

export function countryName(code: string | undefined | null): string {
  const map: Record<string, string> = {
    BD: 'Bangladesh',
    IN: 'India',
    US: 'United States',
    GB: 'United Kingdom',
    CA: 'Canada',
    AU: 'Australia',
    MY: 'Malaysia',
    SG: 'Singapore',
    AE: 'UAE',
    SA: 'Saudi Arabia',
  };
  return map[(code || 'BD').toUpperCase()] || (code || 'Bangladesh').toUpperCase();
}
