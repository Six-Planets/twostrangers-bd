export type ThemeMode = 'dark' | 'light';
export type ChatMode = 'random' | 'meetngreet' | 'matrimonial' | 'truelove';
export type RegionFilter = 'worldwide' | 'bangladesh';
export type GenderFilter = 'opposite' | 'all' | 'female' | 'male';

export interface UserProfile {
  id: string;
  displayName: string | null;
  country: string;
  isVerified: boolean;
  isTempVerified?: boolean;
  docType?: string | null;
  verifiedAt: string | null;
  verifiedGender: 'female' | 'male' | null;
  estimatedAge: number | null;
  verificationConfidence: number | null;
  trueloveBio: string;
  trueloveInterests: string[];
  trueloveIntent: string;
  trueloveAgePref: string;
  walletBalanceBdt: number;
  totalEarnedBdt: number;
  tokenBalance?: number;
  meetGreeting?: string;
  paidEarnEnabled?: boolean;
  createdAt: string;
  lastSeenAt: string;
}

export interface MeetNGreetLaunchOptions {
  genderFilter: GenderFilter;
  greeting: string;
  paidPriority: boolean;
  paidTier: 'text' | 'voice' | 'video';
  earnerOptIn: boolean;
}

export interface MatrimonialProfile {
  user_id: string;
  full_name: string;
  gender: 'male' | 'female';
  age: number;
  height?: string;
  marital_status?: string;
  religion?: string;
  division?: string;
  city?: string;
  education?: string;
  profession?: string;
  income_range?: string;
  family_info?: string;
  about?: string;
  partner_age_min?: number;
  partner_age_max?: number;
  partner_division?: string;
  partner_expectations?: string;
  photo_url?: string | null;
  matchScore?: number;
  matchReasons?: string[];
  proposalStatus?: string | null;
  proposalId?: string | null;
  proposalDirection?: 'sent' | 'received' | null;
  chatSessionId?: string | null;
}

export interface BanStatus {
  banned: boolean;
  strike_count: number;
  ban_id: string | null;
  ban_reason: string | null;
  banned_until: string | null;
  is_permanent: number | boolean;
  appeal_text?: string | null;
  appeal_status?: string | null;
  appeal_reply?: string | null;
}

export interface PeerInfo {
  country: string;
  isVerified: boolean;
  verifiedGender: 'female' | 'male' | null;
  displayName?: string;
  estimatedAge?: number | null;
  bio?: string;
  interests?: string[];
  intent?: string;
}

export interface CompatibilityInfo {
  score: number;
  sharedInterests: string[];
  icebreakers: string[];
}

export interface ChatMessage {
  id: string;
  clientTempId?: string;
  sessionId: string;
  senderId: string;
  type: 'text' | 'voice' | 'image' | 'video' | 'system' | 'call_event';
  content: string;
  hadPiiRedacted?: boolean;
  safetyNote?: string | null;
  audioUrl?: string | null;
  audioDurationSec?: number;
  waveform?: number[];
  mediaUrl?: string | null;
  mediaMime?: string | null;
  mediaSizeBytes?: number;
  mediaName?: string | null;
  reactions?: Record<string, string>;
  seenAt?: string | null;
  createdAt: string;
}

export interface FriendItem {
  friendCode: string;
  name: string;
  online: boolean;
  createdAt: string;
  lastChattedAt?: string | null;
}

export interface EarningsEntry {
  id: string;
  type: string;
  amount_bdt: number;
  description: string;
  payout_method?: string;
  payout_account?: string;
  status: string;
  created_at: string;
}

export interface ActiveCallState {
  callId: string;
  sessionId: string;
  callType: 'voice' | 'video';
  direction: 'outgoing' | 'incoming';
  status: 'ringing' | 'active';
  startedAtMs?: number;
}
