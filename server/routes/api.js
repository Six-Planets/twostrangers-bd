import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import express from 'express';
import multer from 'multer';
import { v4 as uuidv4 } from 'uuid';
import {
  db,
  toPlain,
  toPlainList,
  getOrCreateUser,
  formatUserPublic,
  isUserBanned,
} from '../db.js';
import { redactPII } from '../filter.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..', '..');
const voiceDir = path.join(rootDir, 'uploads', 'voice');
const verifDir = path.join(rootDir, 'uploads', 'verifications');
fs.mkdirSync(voiceDir, { recursive: true });
fs.mkdirSync(verifDir, { recursive: true });

const voiceStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, voiceDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '') || '.webm';
    cb(null, `${Date.now()}-${uuidv4().slice(0, 8)}${ext}`);
  },
});
const uploadVoice = multer({
  storage: voiceStorage,
  limits: { fileSize: 15 * 1024 * 1024 },
});

export function createApiRouter() {
  const router = express.Router();

  router.get('/health', (_req, res) => {
    const row = toPlain(db.prepare('SELECT COUNT(*) AS sessions FROM chat_sessions').get());
    res.json({ ok: true, db: 'connected', sessions: row?.sessions || 0 });
  });

  // Initialize or fetch user profile
  router.post('/user/init', (req, res) => {
    const { deviceId, country } = req.body || {};
    if (!deviceId) return res.status(400).json({ error: 'deviceId is required' });
    const user = getOrCreateUser(String(deviceId), country || 'BD');
    const ban = isUserBanned(user.id);
    res.json({ user: formatUserPublic(user), ban });
  });

  router.get('/user/:deviceId', (req, res) => {
    const user = getOrCreateUser(req.params.deviceId);
    const ban = isUserBanned(user.id);
    res.json({ user: formatUserPublic(user), ban });
  });

  // Update TrueLove dating profile
  router.put('/user/:deviceId/truelove', (req, res) => {
    const { deviceId } = req.params;
    const { displayName, bio, interests, intent, agePref } = req.body || {};
    const user = getOrCreateUser(deviceId);
    if (!user.is_verified) {
      return res.status(403).json({ error: 'Face Verification is required for TrueLove Mode.' });
    }

    const cleanInterests = Array.isArray(interests) ? interests.slice(0, 8).map(String) : [];
    db.prepare(
      `UPDATE users
       SET display_name = ?, truelove_bio = ?, truelove_interests = ?, truelove_intent = ?, truelove_age_pref = ?
       WHERE id = ?`
    ).run(
      String(displayName || user.display_name || 'Verified Member').slice(0, 32),
      String(bio || '').slice(0, 240),
      JSON.stringify(cleanInterests),
      String(intent || 'Serious Relationship').slice(0, 48),
      String(agePref || 'any'),
      deviceId
    );

    const updated = toPlain(db.prepare('SELECT * FROM users WHERE id = ?').get(deviceId));
    res.json({ user: formatUserPublic(updated) });
  });

  // Tinder-style Face Verification submission
  router.post('/verification/submit', (req, res) => {
    const {
      deviceId,
      detectedGender,
      genderConfidence,
      estimatedAge,
      livenessScore,
      challenges,
      descriptor,
      selfieDataUrl,
      method = 'live_camera',
    } = req.body || {};

    if (!deviceId) return res.status(400).json({ error: 'deviceId is required' });
    const normalizedGender =
      String(detectedGender || '').toLowerCase() === 'female' ? 'female' : 'male';
    const ageNum = Math.max(18, Math.min(80, Math.round(Number(estimatedAge || 22))));
    const conf = Math.max(0.5, Math.min(0.99, Number(genderConfidence || 0.92)));
    const liveness = Math.max(0.5, Math.min(1.0, Number(livenessScore || 0.95)));

    const user = getOrCreateUser(deviceId);
    const now = new Date().toISOString();

    let selfieUrl = null;
    if (typeof selfieDataUrl === 'string' && selfieDataUrl.startsWith('data:image/')) {
      try {
        const base64 = selfieDataUrl.split(',')[1];
        const fileName = `${deviceId.slice(0, 12)}-${Date.now()}.jpg`;
        fs.writeFileSync(path.join(verifDir, fileName), Buffer.from(base64, 'base64'));
        selfieUrl = `/uploads/verifications/${fileName}`;
      } catch {
        selfieUrl = null;
      }
    }

    const descriptorHash = crypto
      .createHash('sha256')
      .update(JSON.stringify(descriptor || [deviceId, normalizedGender, ageNum]))
      .digest('hex')
      .slice(0, 32);

    const verifId = uuidv4();
    db.prepare(
      `INSERT INTO verifications (
        id, user_id, status, detected_gender, gender_confidence, estimated_age,
        liveness_score, challenges_json, face_descriptor_hash, selfie_url, method, created_at
      ) VALUES (?, ?, 'verified', ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      verifId,
      deviceId,
      normalizedGender,
      conf,
      ageNum,
      liveness,
      JSON.stringify(Array.isArray(challenges) ? challenges : ['center', 'turn', 'smile']),
      descriptorHash,
      selfieUrl,
      method,
      now
    );

    // Give a welcome bonus of ৳25 BDT to newly verified female users for Chat-to-Earn
    let bonusCredited = 0;
    if (normalizedGender === 'female' && !user.is_verified) {
      bonusCredited = 25.0;
      db.prepare(
        `INSERT INTO earnings_ledger (id, user_id, type, amount_bdt, description, status, created_at)
         VALUES (?, ?, 'truelove_bonus', ?, 'Welcome Bonus: Verified Female Chat-to-Earn Unlocked', 'credited', ?)`
      ).run(uuidv4(), deviceId, bonusCredited, now);
    }

    db.prepare(
      `UPDATE users
       SET is_verified = 1,
           verified_at = ?,
           verified_gender = ?,
           estimated_age = ?,
           verification_confidence = ?,
           face_descriptor_hash = ?,
           selfie_url = COALESCE(?, selfie_url),
           wallet_balance_bdt = ROUND(COALESCE(wallet_balance_bdt, 0) + ?, 2),
           total_earned_bdt = ROUND(COALESCE(total_earned_bdt, 0) + ?, 2)
       WHERE id = ?`
    ).run(
      now,
      normalizedGender,
      ageNum,
      conf,
      descriptorHash,
      selfieUrl,
      bonusCredited,
      bonusCredited,
      deviceId
    );

    const updated = toPlain(db.prepare('SELECT * FROM users WHERE id = ?').get(deviceId));
    res.json({
      ok: true,
      verificationId: verifId,
      welcomeBonusBdt: bonusCredited,
      user: formatUserPublic(updated),
    });
  });

  // Female Verified Users "Chat to Earn" Wallet & Withdrawals
  router.get('/earnings/:deviceId', (req, res) => {
    const user = getOrCreateUser(req.params.deviceId);
    const ledger = toPlainList(
      db
        .prepare(
          `SELECT * FROM earnings_ledger WHERE user_id = ? ORDER BY created_at DESC LIMIT 50`
        )
        .all(req.params.deviceId)
    );
    res.json({
      eligible: Boolean(user.is_verified && user.verified_gender === 'female'),
      walletBalanceBdt: Number((user.wallet_balance_bdt || 0).toFixed(2)),
      totalEarnedBdt: Number((user.total_earned_bdt || 0).toFixed(2)),
      rates: {
        chatMessage: 0.75,
        voiceMessage: 3.0,
        voiceCallPerMin: 5.0,
        videoCallPerMin: 10.0,
        trueloveMatchBonus: 10.0,
      },
      ledger,
    });
  });

  router.post('/earnings/:deviceId/withdraw', (req, res) => {
    const { deviceId } = req.params;
    const { amountBdt, payoutMethod = 'bKash', payoutAccount } = req.body || {};
    const user = getOrCreateUser(deviceId);

    if (!user.is_verified || user.verified_gender !== 'female') {
      return res.status(403).json({ error: 'Chat to Earn payouts are exclusive to Female Verified Users.' });
    }

    const amount = Number(amountBdt || 0);
    if (!payoutAccount || String(payoutAccount).trim().length < 6) {
      return res.status(400).json({ error: 'Please enter a valid bKash / Nagad / Rocket number.' });
    }
    if (amount < 10 || amount > (user.wallet_balance_bdt || 0)) {
      return res.status(400).json({
        error: `Withdrawal amount must be between ৳10 and ৳${Number(user.wallet_balance_bdt || 0).toFixed(2)}.`,
      });
    }

    const now = new Date().toISOString();
    const id = uuidv4();
    db.prepare(
      `INSERT INTO earnings_ledger (
        id, user_id, type, amount_bdt, description, payout_method, payout_account, status, created_at
      ) VALUES (?, ?, 'payout_request', ?, ?, ?, ?, 'processing', ?)`
    ).run(
      id,
      deviceId,
      -amount,
      `Withdrawal via ${payoutMethod} (${payoutAccount})`,
      payoutMethod,
      String(payoutAccount).trim(),
      now
    );

    db.prepare(
      `UPDATE users SET wallet_balance_bdt = ROUND(wallet_balance_bdt - ?, 2) WHERE id = ?`
    ).run(amount, deviceId);

    const updated = toPlain(db.prepare('SELECT * FROM users WHERE id = ?').get(deviceId));
    res.json({
      ok: true,
      payoutId: id,
      walletBalanceBdt: Number((updated.wallet_balance_bdt || 0).toFixed(2)),
    });
  });

  // Voice Message Upload
  router.post('/uploads/voice', uploadVoice.single('audio'), (req, res) => {
    if (!req.file) {
      return res.status(400).json({ error: 'Audio file is required' });
    }
    res.json({
      ok: true,
      audioUrl: `/uploads/voice/${req.file.filename}`,
      size: req.file.size,
    });
  });

  // Saved Chat History for a user (ALL chats, voice messages, and calls saved in SQLite!)
  router.get('/history/:deviceId', (req, res) => {
    const { deviceId } = req.params;
    const sessions = toPlainList(
      db
        .prepare(
          `SELECT s.*,
             (SELECT COUNT(*) FROM messages m WHERE m.session_id = s.id) AS total_messages,
             (SELECT COUNT(*) FROM messages m WHERE m.session_id = s.id AND m.type = 'voice') AS voice_messages,
             (SELECT COUNT(*) FROM calls c WHERE c.session_id = s.id) AS total_calls,
             (SELECT filtered_content FROM messages m WHERE m.session_id = s.id ORDER BY created_at DESC LIMIT 1) AS last_message
           FROM chat_sessions s
           WHERE s.user_a_id = ? OR s.user_b_id = ?
           ORDER BY s.started_at DESC
           LIMIT 100`
        )
        .all(deviceId, deviceId)
    );
    res.json({ sessions });
  });

  router.get('/history/session/:sessionId', (req, res) => {
    const session = toPlain(
      db.prepare(`SELECT * FROM chat_sessions WHERE id = ?`).get(req.params.sessionId)
    );
    if (!session) return res.status(404).json({ error: 'Session not found' });

    const messages = toPlainList(
      db
        .prepare(`SELECT * FROM messages WHERE session_id = ? ORDER BY created_at ASC`)
        .all(req.params.sessionId)
    ).map((m) => ({
      ...m,
      reactions: (() => {
        try {
          return JSON.parse(m.reactions_json || '{}');
        } catch {
          return {};
        }
      })(),
      waveform: (() => {
        try {
          return JSON.parse(m.waveform_json || '[]');
        } catch {
          return [];
        }
      })(),
    }));

    const calls = toPlainList(
      db
        .prepare(`SELECT * FROM calls WHERE session_id = ? ORDER BY started_at ASC`)
        .all(req.params.sessionId)
    );

    res.json({ session, messages, calls });
  });

  // Friends API
  router.get('/friends/:deviceId', (req, res) => {
    const { deviceId } = req.params;
    const rows = toPlainList(
      db
        .prepare(`SELECT * FROM friendships WHERE user_a_id = ? OR user_b_id = ? ORDER BY created_at DESC`)
        .all(deviceId, deviceId)
    );
    res.json({ friends: rows });
  });

  router.delete('/friends/:deviceId/:friendCode', (req, res) => {
    const { deviceId, friendCode } = req.params;
    db.prepare(
      `DELETE FROM friendships WHERE friend_code = ? AND (user_a_id = ? OR user_b_id = ?)`
    ).run(friendCode, deviceId, deviceId);
    res.json({ ok: true });
  });

  // Ban Appeal
  router.post('/appeal', (req, res) => {
    const { deviceId, appealText } = req.body || {};
    if (!deviceId || !appealText) {
      return res.status(400).json({ error: 'deviceId and appealText are required' });
    }
    const clean = redactPII(String(appealText).slice(0, 1000)).text;
    db.prepare(
      `UPDATE moderation_status SET appeal_text = ?, appeal_status = 'pending', updated_at = ? WHERE user_id = ?`
    ).run(clean, new Date().toISOString(), deviceId);
    res.json({ ok: true, status: 'pending' });
  });

  // Feedback
  router.post('/feedback', (req, res) => {
    const { category, choice, comment } = req.body || {};
    if (!category || !choice) {
      return res.status(400).json({ error: 'category and choice are required' });
    }
    const cleanComment = comment ? redactPII(String(comment).slice(0, 500)).text : '';
    const id = uuidv4();
    db.prepare(
      `INSERT INTO feedback_submissions (id, category, choice, comment, created_at) VALUES (?, ?, ?, ?, ?)`
    ).run(id, String(category), String(choice), cleanComment, new Date().toISOString());
    res.json({ ok: true, id });
  });

  // Help Center tickets
  router.post('/help', (req, res) => {
    const { type, topic, message, email, incidentTime } = req.body || {};
    if (!type || !message) {
      return res.status(400).json({ error: 'type and message are required' });
    }
    const id = uuidv4();
    db.prepare(
      `INSERT INTO help_tickets (id, type, topic, message, email, incident_time, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      String(type),
      topic ? String(topic) : null,
      String(message).slice(0, 4000),
      email ? String(email).slice(0, 200) : null,
      incidentTime ? String(incidentTime).slice(0, 100) : null,
      new Date().toISOString()
    );
    res.json({ ok: true, id });
  });

  // Admin & DB Explorer endpoints
  router.get('/admin/overview', (_req, res) => {
    const counts = {
      users: toPlain(db.prepare('SELECT COUNT(*) AS c FROM users').get())?.c || 0,
      verifiedUsers: toPlain(db.prepare('SELECT COUNT(*) AS c FROM users WHERE is_verified = 1').get())?.c || 0,
      verifiedFemale: toPlain(db.prepare("SELECT COUNT(*) AS c FROM users WHERE is_verified = 1 AND verified_gender = 'female'").get())?.c || 0,
      verifiedMale: toPlain(db.prepare("SELECT COUNT(*) AS c FROM users WHERE is_verified = 1 AND verified_gender = 'male'").get())?.c || 0,
      sessions: toPlain(db.prepare('SELECT COUNT(*) AS c FROM chat_sessions').get())?.c || 0,
      messages: toPlain(db.prepare('SELECT COUNT(*) AS c FROM messages').get())?.c || 0,
      voiceMessages: toPlain(db.prepare("SELECT COUNT(*) AS c FROM messages WHERE type = 'voice'").get())?.c || 0,
      calls: toPlain(db.prepare('SELECT COUNT(*) AS c FROM calls').get())?.c || 0,
      reports: toPlain(db.prepare('SELECT COUNT(*) AS c FROM reports').get())?.c || 0,
      totalPayoutsBdt: toPlain(db.prepare("SELECT COALESCE(SUM(total_earned_bdt), 0) AS c FROM users").get())?.c || 0,
    };

    const sessions = toPlainList(
      db
        .prepare(
          `SELECT s.*,
             (SELECT COUNT(*) FROM messages m WHERE m.session_id = s.id) AS total_messages,
             (SELECT COUNT(*) FROM calls c WHERE c.session_id = s.id) AS total_calls
           FROM chat_sessions s ORDER BY s.started_at DESC LIMIT 50`
        )
        .all()
    );

    const verifications = toPlainList(
      db.prepare(`SELECT * FROM verifications ORDER BY created_at DESC LIMIT 50`).all()
    );

    const reports = toPlainList(
      db.prepare(`SELECT * FROM reports ORDER BY created_at DESC LIMIT 50`).all()
    );

    const moderation = toPlainList(
      db.prepare(`SELECT * FROM moderation_status ORDER BY updated_at DESC LIMIT 50`).all()
    );

    const earnings = toPlainList(
      db.prepare(`SELECT * FROM earnings_ledger ORDER BY created_at DESC LIMIT 50`).all()
    );

    const feedback = toPlainList(
      db.prepare(`SELECT * FROM feedback_submissions ORDER BY created_at DESC LIMIT 50`).all()
    );

    const helpTickets = toPlainList(
      db.prepare(`SELECT * FROM help_tickets ORDER BY created_at DESC LIMIT 50`).all()
    );

    res.json({
      counts,
      sessions,
      verifications,
      reports,
      moderation,
      earnings,
      feedback,
      helpTickets,
    });
  });

  router.post('/admin/unban', (req, res) => {
    const { userId } = req.body || {};
    if (!userId) return res.status(400).json({ error: 'userId is required' });
    db.prepare(
      `UPDATE moderation_status
       SET strike_count = 0, banned_until = NULL, is_permanent = 0, ban_reason = NULL,
           appeal_status = 'approved', appeal_reply = 'Your ban has been lifted by moderation.', updated_at = ?
       WHERE user_id = ?`
    ).run(new Date().toISOString(), userId);
    res.json({ ok: true });
  });

  router.post('/admin/ban', (req, res) => {
    const { userId, reason = 'Admin moderation ban', hours = 24 } = req.body || {};
    if (!userId) return res.status(400).json({ error: 'userId is required' });
    const now = new Date();
    const until = new Date(now.getTime() + Number(hours) * 60 * 60 * 1000).toISOString();
    const banId = 'B-' + crypto.randomBytes(2).toString('hex').toUpperCase() + '-' + crypto.randomBytes(2).toString('hex').toUpperCase();
    db.prepare(
      `INSERT INTO moderation_status (user_id, strike_count, ban_id, ban_reason, banned_until, is_permanent, updated_at)
       VALUES (?, 4, ?, ?, ?, 0, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         ban_reason = excluded.ban_reason,
         banned_until = excluded.banned_until,
         updated_at = excluded.updated_at`
    ).run(userId, banId, reason, until, now.toISOString());
    res.json({ ok: true, banId });
  });

  return router;
}
