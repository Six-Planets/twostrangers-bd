import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const defaultDbPath = path.join(rootDir, 'data', 'twostrangers.db');
const dbPath = process.env.DB_PATH ? path.resolve(rootDir, process.env.DB_PATH) : defaultDbPath;

fs.mkdirSync(path.dirname(dbPath), { recursive: true });

export const db = new DatabaseSync(dbPath);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  PRAGMA synchronous = NORMAL;

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    display_name TEXT,
    country TEXT DEFAULT 'BD',
    is_verified INTEGER DEFAULT 0,
    verified_at TEXT,
    verified_gender TEXT,
    estimated_age INTEGER,
    verification_confidence REAL,
    face_descriptor_hash TEXT,
    selfie_url TEXT,
    truelove_bio TEXT,
    truelove_interests TEXT DEFAULT '[]',
    truelove_intent TEXT DEFAULT 'Serious Relationship',
    truelove_age_pref TEXT DEFAULT 'any',
    wallet_balance_bdt REAL DEFAULT 0,
    total_earned_bdt REAL DEFAULT 0,
    created_at TEXT NOT NULL,
    last_seen_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS chat_sessions (
    id TEXT PRIMARY KEY,
    mode TEXT NOT NULL,
    region TEXT DEFAULT 'worldwide',
    user_a_id TEXT NOT NULL,
    user_b_id TEXT NOT NULL,
    user_a_country TEXT DEFAULT 'BD',
    user_b_country TEXT DEFAULT 'BD',
    compatibility_score INTEGER,
    started_at TEXT NOT NULL,
    ended_at TEXT,
    end_reason TEXT,
    msg_count_a INTEGER DEFAULT 0,
    msg_count_b INTEGER DEFAULT 0,
    friend_offer_state TEXT DEFAULT 'none'
  );

  CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    sender_id TEXT NOT NULL,
    type TEXT NOT NULL,
    raw_content TEXT,
    filtered_content TEXT,
    had_pii_redacted INTEGER DEFAULT 0,
    filter_severity TEXT,
    safety_note TEXT,
    audio_url TEXT,
    audio_duration_sec REAL,
    waveform_json TEXT,
    reactions_json TEXT DEFAULT '{}',
    seen_at TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS calls (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    caller_id TEXT NOT NULL,
    callee_id TEXT NOT NULL,
    call_type TEXT NOT NULL,
    status TEXT NOT NULL,
    started_at TEXT NOT NULL,
    answered_at TEXT,
    ended_at TEXT,
    duration_sec INTEGER DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS verifications (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    status TEXT NOT NULL,
    detected_gender TEXT,
    gender_confidence REAL,
    estimated_age INTEGER,
    liveness_score REAL,
    challenges_json TEXT,
    face_descriptor_hash TEXT,
    selfie_url TEXT,
    method TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS earnings_ledger (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    session_id TEXT,
    type TEXT NOT NULL,
    amount_bdt REAL NOT NULL,
    description TEXT,
    payout_method TEXT,
    payout_account TEXT,
    status TEXT DEFAULT 'credited',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS friendships (
    id TEXT PRIMARY KEY,
    friend_code TEXT UNIQUE NOT NULL,
    user_a_id TEXT NOT NULL,
    user_b_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    last_chatted_at TEXT
  );

  CREATE TABLE IF NOT EXISTS reports (
    id TEXT PRIMARY KEY,
    session_id TEXT,
    reporter_id TEXT NOT NULL,
    reported_id TEXT NOT NULL,
    reason TEXT NOT NULL,
    messages_snapshot_json TEXT,
    status TEXT DEFAULT 'open',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS blocks (
    id TEXT PRIMARY KEY,
    blocker_id TEXT NOT NULL,
    blocked_id TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS moderation_status (
    user_id TEXT PRIMARY KEY,
    strike_count INTEGER DEFAULT 0,
    ban_id TEXT,
    ban_reason TEXT,
    banned_until TEXT,
    is_permanent INTEGER DEFAULT 0,
    quiet_zone_until TEXT,
    appeal_text TEXT,
    appeal_status TEXT,
    appeal_reply TEXT,
    updated_at TEXT
  );

  CREATE TABLE IF NOT EXISTS feedback_submissions (
    id TEXT PRIMARY KEY,
    category TEXT NOT NULL,
    choice TEXT NOT NULL,
    comment TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS help_tickets (
    id TEXT PRIMARY KEY,
    type TEXT NOT NULL,
    topic TEXT,
    message TEXT NOT NULL,
    email TEXT,
    incident_time TEXT,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_messages_session ON messages(session_id, created_at);
  CREATE INDEX IF NOT EXISTS idx_sessions_users ON chat_sessions(user_a_id, user_b_id, started_at);
  CREATE INDEX IF NOT EXISTS idx_calls_session ON calls(session_id, started_at);
  CREATE INDEX IF NOT EXISTS idx_earnings_user ON earnings_ledger(user_id, created_at);
  CREATE INDEX IF NOT EXISTS idx_blocks_pair ON blocks(blocker_id, blocked_id, expires_at);
  CREATE INDEX IF NOT EXISTS idx_friendships_users ON friendships(user_a_id, user_b_id);
`);

export function toPlain(row) {
  if (!row) return null;
  return { ...row };
}

export function toPlainList(rows) {
  if (!Array.isArray(rows)) return [];
  return rows.map((r) => ({ ...r }));
}

export function getOrCreateUser(deviceId, country = 'BD') {
  const now = new Date().toISOString();
  const existing = toPlain(db.prepare('SELECT * FROM users WHERE id = ?').get(deviceId));
  if (existing) {
    db.prepare('UPDATE users SET last_seen_at = ? WHERE id = ?').run(now, deviceId);
    return { ...existing, last_seen_at: now };
  }
  db.prepare(
    `INSERT INTO users (id, country, created_at, last_seen_at) VALUES (?, ?, ?, ?)`
  ).run(deviceId, country || 'BD', now, now);
  return toPlain(db.prepare('SELECT * FROM users WHERE id = ?').get(deviceId));
}

export function formatUserPublic(user) {
  if (!user) return null;
  let interests = [];
  try {
    interests = user.truelove_interests ? JSON.parse(user.truelove_interests) : [];
  } catch {
    interests = [];
  }
  return {
    id: user.id,
    displayName: user.display_name || null,
    country: user.country || 'BD',
    isVerified: Boolean(user.is_verified),
    verifiedAt: user.verified_at || null,
    verifiedGender: user.verified_gender || null,
    estimatedAge: user.estimated_age || null,
    verificationConfidence: user.verification_confidence || null,
    trueloveBio: user.truelove_bio || '',
    trueloveInterests: Array.isArray(interests) ? interests : [],
    trueloveIntent: user.truelove_intent || 'Serious Relationship',
    trueloveAgePref: user.truelove_age_pref || 'any',
    walletBalanceBdt: Number((user.wallet_balance_bdt || 0).toFixed(2)),
    totalEarnedBdt: Number((user.total_earned_bdt || 0).toFixed(2)),
    createdAt: user.created_at,
    lastSeenAt: user.last_seen_at,
  };
}

export function getModerationStatus(userId) {
  const row = toPlain(db.prepare('SELECT * FROM moderation_status WHERE user_id = ?').get(userId));
  if (!row) {
    return {
      user_id: userId,
      strike_count: 0,
      ban_id: null,
      ban_reason: null,
      banned_until: null,
      is_permanent: 0,
      quiet_zone_until: null,
      appeal_text: null,
      appeal_status: null,
      appeal_reply: null,
    };
  }
  return row;
}

export function isUserBanned(userId) {
  const mod = getModerationStatus(userId);
  if (mod.is_permanent) {
    return { banned: true, ...mod };
  }
  if (mod.banned_until) {
    const until = new Date(mod.banned_until).getTime();
    if (until > Date.now()) {
      return { banned: true, ...mod };
    }
    // Ban expired automatically
    db.prepare(
      `UPDATE moderation_status SET banned_until = NULL, ban_reason = NULL, updated_at = ? WHERE user_id = ?`
    ).run(new Date().toISOString(), userId);
  }
  return { banned: false, ...mod };
}

export function ensureDemoBotUsers() {
  const now = new Date().toISOString();
  const bots = [
    {
      id: 'demo-stranger-female',
      display_name: 'Nadia (Demo)',
      country: 'BD',
      is_verified: 1,
      verified_gender: 'female',
      estimated_age: 23,
      verification_confidence: 0.97,
      truelove_bio: 'Coffee lover, late-night music, and meaningful conversations in Dhaka.',
      truelove_interests: JSON.stringify(['Coffee', 'Music', 'Travel', 'Books', 'Photography']),
      truelove_intent: 'Serious Relationship',
    },
    {
      id: 'demo-stranger-male',
      display_name: 'Arafat (Demo)',
      country: 'BD',
      is_verified: 1,
      verified_gender: 'male',
      estimated_age: 25,
      verification_confidence: 0.96,
      truelove_bio: 'Cricket, software engineering, road trips, and good tea.',
      truelove_interests: JSON.stringify(['Cricket', 'Tech', 'Travel', 'Coffee', 'Movies']),
      truelove_intent: 'Serious Relationship',
    },
  ];
  for (const bot of bots) {
    const exists = db.prepare('SELECT id FROM users WHERE id = ?').get(bot.id);
    if (!exists) {
      db.prepare(
        `INSERT INTO users (
          id, display_name, country, is_verified, verified_at, verified_gender,
          estimated_age, verification_confidence, truelove_bio, truelove_interests,
          truelove_intent, created_at, last_seen_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        bot.id,
        bot.display_name,
        bot.country,
        bot.is_verified,
        now,
        bot.verified_gender,
        bot.estimated_age,
        bot.verification_confidence,
        bot.truelove_bio,
        bot.truelove_interests,
        bot.truelove_intent,
        now,
        now
      );
    }
  }
}

ensureDemoBotUsers();
