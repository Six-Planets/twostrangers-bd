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

  CREATE TABLE IF NOT EXISTS token_purchases (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    package_id TEXT NOT NULL,
    tokens INTEGER NOT NULL,
    price_bdt REAL NOT NULL,
    payment_method TEXT NOT NULL,
    sender_number TEXT,
    trx_id TEXT,
    status TEXT DEFAULT 'credited',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS token_ledger (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    session_id TEXT,
    type TEXT NOT NULL,
    tokens_delta INTEGER NOT NULL,
    amount_bdt REAL NOT NULL,
    earner_user_id TEXT,
    earner_bdt REAL DEFAULT 0,
    platform_profit_bdt REAL DEFAULT 0,
    description TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS platform_revenue (
    id TEXT PRIMARY KEY,
    source_type TEXT NOT NULL,
    session_id TEXT,
    payer_user_id TEXT,
    earner_user_id TEXT,
    gross_bdt REAL NOT NULL,
    earner_share_bdt REAL NOT NULL,
    platform_profit_bdt REAL NOT NULL,
    description TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS matrimonial_profiles (
    user_id TEXT PRIMARY KEY,
    full_name TEXT NOT NULL,
    gender TEXT NOT NULL,
    age INTEGER NOT NULL,
    height TEXT,
    marital_status TEXT DEFAULT 'Unmarried',
    religion TEXT DEFAULT 'Islam',
    division TEXT DEFAULT 'Dhaka',
    city TEXT,
    education TEXT,
    profession TEXT,
    income_range TEXT,
    family_info TEXT,
    about TEXT,
    partner_age_min INTEGER DEFAULT 18,
    partner_age_max INTEGER DEFAULT 35,
    partner_division TEXT DEFAULT 'Any',
    partner_expectations TEXT,
    photo_url TEXT,
    is_active INTEGER DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS matrimonial_proposals (
    id TEXT PRIMARY KEY,
    from_user_id TEXT NOT NULL,
    to_user_id TEXT NOT NULL,
    match_score INTEGER NOT NULL,
    note TEXT,
    status TEXT DEFAULT 'pending',
    chat_session_id TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_messages_session ON messages(session_id, created_at);
  CREATE INDEX IF NOT EXISTS idx_sessions_users ON chat_sessions(user_a_id, user_b_id, started_at);
  CREATE INDEX IF NOT EXISTS idx_calls_session ON calls(session_id, started_at);
  CREATE INDEX IF NOT EXISTS idx_earnings_user ON earnings_ledger(user_id, created_at);
  CREATE INDEX IF NOT EXISTS idx_blocks_pair ON blocks(blocker_id, blocked_id, expires_at);
  CREATE INDEX IF NOT EXISTS idx_friendships_users ON friendships(user_a_id, user_b_id);
  CREATE INDEX IF NOT EXISTS idx_token_ledger_user ON token_ledger(user_id, created_at);
  CREATE INDEX IF NOT EXISTS idx_platform_rev_created ON platform_revenue(created_at);
  CREATE INDEX IF NOT EXISTS idx_matrimonial_gender ON matrimonial_profiles(gender, is_active);
  CREATE INDEX IF NOT EXISTS idx_matrimonial_proposals ON matrimonial_proposals(from_user_id, to_user_id, status);
`);

// Safe additive migrations for existing SQLite databases
function ensureColumn(table, col, def) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all();
  if (!cols.some((c) => c.name === col)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
  }
}

ensureColumn('users', 'is_temp_verified', 'INTEGER DEFAULT 0');
ensureColumn('users', 'phone_number', 'TEXT');
ensureColumn('users', 'doc_type', 'TEXT');
ensureColumn('users', 'doc_number', 'TEXT');
ensureColumn('users', 'token_balance', 'INTEGER DEFAULT 0');
ensureColumn('users', 'meet_greeting', "TEXT DEFAULT ''");
ensureColumn('users', 'paid_earn_enabled', 'INTEGER DEFAULT 0');

ensureColumn('chat_sessions', 'is_paid', 'INTEGER DEFAULT 0');
ensureColumn('chat_sessions', 'payer_user_id', 'TEXT');
ensureColumn('chat_sessions', 'earner_user_id', 'TEXT');
ensureColumn('chat_sessions', 'paid_tier', 'TEXT');
ensureColumn('chat_sessions', 'tokens_spent', 'INTEGER DEFAULT 0');

ensureColumn('verifications', 'doc_type', 'TEXT');
ensureColumn('verifications', 'doc_number', 'TEXT');
ensureColumn('verifications', 'phone_number', 'TEXT');
ensureColumn('verifications', 'doc_front_url', 'TEXT');
ensureColumn('verifications', 'doc_back_url', 'TEXT');
ensureColumn('verifications', 'verification_token', 'TEXT');
ensureColumn('verifications', 'token_used', 'INTEGER DEFAULT 0');

ensureColumn('messages', 'media_url', 'TEXT');
ensureColumn('messages', 'media_mime', 'TEXT');
ensureColumn('messages', 'media_size_bytes', 'INTEGER');
ensureColumn('messages', 'media_name', 'TEXT');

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
    isTempVerified: Boolean(user.is_temp_verified),
    verifiedAt: user.verified_at || null,
    verifiedGender: user.verified_gender || null,
    estimatedAge: user.estimated_age || null,
    verificationConfidence: user.verification_confidence || null,
    docType: user.doc_type || null,
    trueloveBio: user.truelove_bio || '',
    trueloveInterests: Array.isArray(interests) ? interests : [],
    trueloveIntent: user.truelove_intent || 'Serious Relationship',
    trueloveAgePref: user.truelove_age_pref || 'any',
    walletBalanceBdt: Number((user.wallet_balance_bdt || 0).toFixed(2)),
    totalEarnedBdt: Number((user.total_earned_bdt || 0).toFixed(2)),
    tokenBalance: Number(user.token_balance || 0),
    meetGreeting: user.meet_greeting || '',
    paidEarnEnabled: Boolean(user.paid_earn_enabled),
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

export function resetTempVerificationIfActive(userId) {
  if (!userId) return false;
  const user = toPlain(db.prepare('SELECT is_temp_verified FROM users WHERE id = ?').get(userId));
  if (user && user.is_temp_verified) {
    db.prepare(
      `UPDATE users
       SET is_verified = 0, is_temp_verified = 0, verified_at = NULL
       WHERE id = ? AND is_temp_verified = 1`
    ).run(userId);
    return true;
  }
  return false;
}

/**
 * Realistic Token Economy Split (1 Token = ৳1 BDT):
 *  - Deducts tokens from Male payer's real purchased token balance
 *  - Credits 70% to Verified Female Earner's BDT wallet (only when she enabled Paid Chat-to-Earn)
 *  - Records 30% as Platform Profit in the App Owner's revenue account
 */
export function processPaidTokenSplit({
  payerId,
  earnerId,
  sessionId,
  tokens,
  type,
  description,
  idGen,
}) {
  const cost = Math.max(1, Math.round(Number(tokens || 0)));
  const payer = toPlain(db.prepare('SELECT id, token_balance FROM users WHERE id = ?').get(payerId));
  const currentBal = Number(payer?.token_balance || 0);
  if (!payer || currentBal < cost) {
    return { ok: false, insufficientTokens: true, needed: cost, balance: currentBal };
  }

  const now = new Date().toISOString();
  const grossBdt = Number(cost.toFixed(2));
  const earnerShareBdt = Number((grossBdt * 0.7).toFixed(2));
  const platformProfitBdt = Number((grossBdt - earnerShareBdt).toFixed(2));

  db.prepare(`UPDATE users SET token_balance = MAX(0, COALESCE(token_balance, 0) - ?) WHERE id = ?`).run(
    cost,
    payerId
  );

  if (sessionId) {
    db.prepare(
      `UPDATE chat_sessions SET tokens_spent = COALESCE(tokens_spent, 0) + ? WHERE id = ?`
    ).run(cost, sessionId);
  }

  const nextId = () => (typeof idGen === 'function' ? idGen() : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);

  db.prepare(
    `INSERT INTO token_ledger (
      id, user_id, session_id, type, tokens_delta, amount_bdt,
      earner_user_id, earner_bdt, platform_profit_bdt, description, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    nextId(),
    payerId,
    sessionId || null,
    type,
    -cost,
    grossBdt,
    earnerId || null,
    earnerShareBdt,
    platformProfitBdt,
    description,
    now
  );

  db.prepare(
    `INSERT INTO platform_revenue (
      id, source_type, session_id, payer_user_id, earner_user_id,
      gross_bdt, earner_share_bdt, platform_profit_bdt, description, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    nextId(),
    type,
    sessionId || null,
    payerId,
    earnerId || null,
    grossBdt,
    earnerShareBdt,
    platformProfitBdt,
    description,
    now
  );

  let earnerReward = null;
  if (earnerId) {
    const earner = toPlain(
      db.prepare('SELECT id, is_verified, verified_gender FROM users WHERE id = ?').get(earnerId)
    );
    if (earner && earner.is_verified && earner.verified_gender === 'female') {
      const ledgerId = nextId();
      db.prepare(
        `INSERT INTO earnings_ledger (id, user_id, session_id, type, amount_bdt, description, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 'credited', ?)`
      ).run(ledgerId, earnerId, sessionId || null, type, earnerShareBdt, description, now);

      db.prepare(
        `UPDATE users
         SET wallet_balance_bdt = ROUND(COALESCE(wallet_balance_bdt, 0) + ?, 2),
             total_earned_bdt = ROUND(COALESCE(total_earned_bdt, 0) + ?, 2)
         WHERE id = ?`
      ).run(earnerShareBdt, earnerShareBdt, earnerId);

      const updatedEarner = toPlain(
        db.prepare('SELECT wallet_balance_bdt, total_earned_bdt FROM users WHERE id = ?').get(earnerId)
      );
      earnerReward = {
        ledgerId,
        type,
        amountBdt: earnerShareBdt,
        description,
        walletBalanceBdt: Number((updatedEarner?.wallet_balance_bdt || 0).toFixed(2)),
        totalEarnedBdt: Number((updatedEarner?.total_earned_bdt || 0).toFixed(2)),
      };
    }
  }

  const updatedPayer = toPlain(db.prepare('SELECT token_balance FROM users WHERE id = ?').get(payerId));
  return {
    ok: true,
    tokensSpent: cost,
    payerBalance: Number(updatedPayer?.token_balance || 0),
    earnerReward,
    platformProfitBdt,
  };
}

// Clean up any legacy demo records
try {
  db.prepare("DELETE FROM users WHERE id LIKE 'demo-%'").run();
} catch {
  // ignore
}
