import crypto from 'node:crypto';
import { db, getModerationStatus } from './db.js';

// Severe/explicit word patterns across English, Bangla & Banglish (with common obfuscations)
const SEVERE_PATTERNS = [
  /\b(fuck|f\*ck|fuk|shit|bitch|slut|whore|cunt|dick|cock|pussy|nude|nudes|porn|sex|rape|kill\s*yourself|kys)\b/i,
  /\b(magi|khanki|bessa|chod|chuda|chudi|chud|shala|bokachoda|madarchod|bahenchod|banchod|mc|bc|bal|bara|gud|dhon|nunu|heda)\b/i,
  /(মাগি|খানকি|বেশ্যা|চুদ|বোকাচোদা|মাদারচোদ|বাল|ধোন|গুদ)/i,
];

const MILD_PATTERNS = [
  /\b(idiot|stupid|dumb|loser|ugly|trash|shut\s*up|moron|pagol|gadha|bolod|chagol|harami)\b/i,
  /(পাগল|গাধা|বলদ|ছাগল|হারামি)/i,
];

const SCAM_PATTERNS = [
  /\b(bkash|b-kash|nagad|rocket|recharge|send\s*money|taka\s*dao|taka\s*pathao|upi|crypto|investment|telegram\s*vip)\b/i,
];

const PUSHY_VIDEO_PATTERNS = [
  /\b(cam\s*to\s*cam|snapchat|whatsapp|telegram|imo|messenger|insta\s*id|fb\s*id)\b/i,
];

const UNDER_18_PATTERNS = [
  /\b(?:i\s*am|i'm|im|ami|age)\s*(1[0-7]|[6-9])\b/i,
  /\b(class\s*[5-9]|class\s*10|ssc\s*candidate|school\s*student)\b/i,
];

// PII patterns: phone numbers (EN + Bangla digits), URLs, emails, @handles
const PHONE_REGEX =
  /(?:\+?\d[\d\s\-().]{6,15}\d|\+?[\u09E6-\u09EF][\u09E6-\u09EF\s\-().]{6,15}[\u09E6-\u09EF])/g;
const URL_REGEX =
  /(?:https?:\/\/[^\s]+|www\.[^\s]+|\b[a-z0-9-]+(?:\.[a-z]{2,}){1,2}(?:\/[^\s]*)?)/gi;
const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const HANDLE_REGEX = /(?:^|\s)@[a-zA-Z0-9_.]{3,30}/g;

// In-memory spam tracker (last 15 minutes): hash -> { countByUser: Map<userId, Set<sessionId>> }
const spamTracker = new Map();

function normalizeForCheck(text) {
  return text
    .toLowerCase()
    .replace(/0/g, 'o')
    .replace(/1/g, 'i')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/5/g, 's')
    .replace(/\$/g, 's')
    .replace(/@/g, 'a')
    .replace(/[._*\-]+/g, ' ')
    .replace(/(.)\1{2,}/g, '$1$1');
}

export function generateBanId() {
  const seg1 = crypto.randomBytes(2).toString('hex').toUpperCase();
  const seg2 = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `B-${seg1}-${seg2}`;
}

export function redactPII(text) {
  let redacted = text;
  let hadPii = false;

  const replaceCheck = (regex, replacer) => {
    redacted = redacted.replace(regex, (m) => {
      hadPii = true;
      return typeof replacer === 'function' ? replacer(m) : replacer;
    });
  };

  replaceCheck(EMAIL_REGEX, '***');
  replaceCheck(URL_REGEX, '***');
  replaceCheck(PHONE_REGEX, '***');
  replaceCheck(HANDLE_REGEX, (m) => (m.startsWith(' ') ? ' ***' : '***'));

  return { text: redacted, hadPii };
}

export function applyStrike(userId, steps = 1, reason = 'Breaking community rules') {
  const now = new Date();
  const existing = getModerationStatus(userId);
  const nextStrike = Math.min(6, (existing.strike_count || 0) + steps);
  let bannedUntil = existing.banned_until;
  let isPermanent = existing.is_permanent || 0;
  let banId = existing.ban_id || generateBanId();
  let banReason = existing.ban_reason;

  // 6-step ladder matching Two Strangers Safety page:
  // 1: Warning, 2: Final warning, 3: 1 hour ban, 4: 24 hour ban, 5: 7 day ban, 6: Banned forever
  if (nextStrike === 3) {
    bannedUntil = new Date(now.getTime() + 60 * 60 * 1000).toISOString();
    banReason = reason;
  } else if (nextStrike === 4) {
    bannedUntil = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();
    banReason = reason;
  } else if (nextStrike === 5) {
    bannedUntil = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();
    banReason = reason;
  } else if (nextStrike >= 6) {
    isPermanent = 1;
    bannedUntil = null;
    banReason = reason;
  }

  db.prepare(
    `INSERT INTO moderation_status (
      user_id, strike_count, ban_id, ban_reason, banned_until, is_permanent, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET
      strike_count = excluded.strike_count,
      ban_id = COALESCE(moderation_status.ban_id, excluded.ban_id),
      ban_reason = excluded.ban_reason,
      banned_until = excluded.banned_until,
      is_permanent = excluded.is_permanent,
      updated_at = excluded.updated_at`
  ).run(userId, nextStrike, banId, banReason, bannedUntil, isPermanent, now.toISOString());

  return {
    strikeCount: nextStrike,
    banId,
    banReason,
    bannedUntil,
    isPermanent: Boolean(isPermanent),
  };
}

export function filterMessage(rawText, userId, sessionId, messageCountInChat = 0) {
  const trimmed = String(rawText || '').trim();
  if (!trimmed) {
    return { blocked: true, reason: 'empty', filteredText: '' };
  }

  const normalized = normalizeForCheck(trimmed);

  // 1. Severe/Explicit check (blocked, +2 strikes or +1 strike)
  for (const pat of SEVERE_PATTERNS) {
    if (pat.test(trimmed) || pat.test(normalized)) {
      const strike = applyStrike(userId, 1, 'Abusive or explicit language');
      return {
        blocked: true,
        severity: 'severe',
        reason: 'Your message was not sent because it contains abusive or explicit words.',
        filteredText: trimmed,
        strike,
      };
    }
  }

  // 2. Redact PII (phone numbers, URLs, emails, @handles -> ***)
  const { text: redactedText, hadPii } = redactPII(trimmed);

  // 3. Mild insults (delivered, +1 mild count)
  let isMild = false;
  for (const pat of MILD_PATTERNS) {
    if (pat.test(trimmed) || pat.test(normalized)) {
      isMild = true;
      break;
    }
  }

  // 4. Spam check (same PII/flagged message sent across 3+ different chats in 15 mins)
  if (hadPii || isMild) {
    const hash = crypto.createHash('sha256').update(redactedText.toLowerCase()).digest('hex');
    const nowMs = Date.now();
    const entry = spamTracker.get(hash) || { sessionsByUser: new Map(), ts: nowMs };
    if (nowMs - entry.ts > 15 * 60 * 1000) {
      entry.sessionsByUser.clear();
      entry.ts = nowMs;
    }
    const userSessions = entry.sessionsByUser.get(userId) || new Set();
    userSessions.add(sessionId);
    entry.sessionsByUser.set(userId, userSessions);
    spamTracker.set(hash, entry);

    if (userSessions.size >= 4) {
      const strike = applyStrike(userId, 1, 'Spam');
      return {
        blocked: true,
        severity: 'spam',
        reason: 'Spam detected: the same message cannot be sent across multiple chats.',
        filteredText: redactedText,
        strike,
      };
    }
  }

  // 5. Safety notes for receiver
  let safetyNote = null;
  if (hadPii) {
    safetyNote =
      'The stranger tried to share contact details. Never share your number, social media or photos with a stranger.';
  } else if (SCAM_PATTERNS.some((p) => p.test(trimmed))) {
    safetyNote =
      'Safety notice: never send money (bKash, Nagad, recharge) to a stranger you met online.';
  } else if (UNDER_18_PATTERNS.some((p) => p.test(trimmed))) {
    safetyNote =
      'Safety notice: Two Strangers is strictly 18+. If the stranger seems under 18, please end the chat and report it.';
  } else if (messageCountInChat < 3 && PUSHY_VIDEO_PATTERNS.some((p) => p.test(trimmed))) {
    safetyNote =
      'Safety notice: be cautious if someone pushes to move to another app right away.';
  }

  return {
    blocked: false,
    severity: isMild ? 'mild' : null,
    filteredText: redactedText,
    hadPii,
    safetyNote,
  };
}
