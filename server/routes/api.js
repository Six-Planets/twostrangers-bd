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
  resetTempVerificationIfActive,
} from '../db.js';
import { redactPII } from '../filter.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..', '..');
const voiceDir = path.join(rootDir, 'uploads', 'voice');
const mediaDir = path.join(rootDir, 'uploads', 'media');
const verifDir = path.join(rootDir, 'uploads', 'verifications');
fs.mkdirSync(voiceDir, { recursive: true });
fs.mkdirSync(mediaDir, { recursive: true });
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

const mediaStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, mediaDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase() || '.bin';
    cb(null, `${Date.now()}-${uuidv4().slice(0, 8)}${ext}`);
  },
});
const uploadMedia = multer({
  storage: mediaStorage,
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith('image/') || file.mimetype.startsWith('video/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image and video files are allowed'));
    }
  },
});

const UNIVERSAL_TEMP_TOKEN = '1010';

function saveBase64Image(dataUrl, prefix) {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) return null;
  try {
    const base64 = dataUrl.split(',')[1];
    if (!base64) return null;
    const ext = dataUrl.includes('image/png') ? '.png' : '.jpg';
    const fileName = `${prefix}-${Date.now()}-${uuidv4().slice(0, 6)}${ext}`;
    fs.writeFileSync(path.join(verifDir, fileName), Buffer.from(base64, 'base64'));
    return `/uploads/verifications/${fileName}`;
  } catch {
    return null;
  }
}

async function dispatchSmsToken(phoneNumber, token) {
  const cleanPhone = String(phoneNumber || '').replace(/[^\d+]/g, '');
  const message = `Your 2 Strangers verification token is ${token}. Enter this token to permanently verify your account.`;

  // Optional BulkSMSBD gateway (set BULKSMSBD_API_KEY + BULKSMSBD_SENDER_ID in env)
  if (process.env.BULKSMSBD_API_KEY && process.env.BULKSMSBD_SENDER_ID) {
    try {
      const url = new URL('http://bulksmsbd.net/api/smsapi');
      url.searchParams.set('api_key', process.env.BULKSMSBD_API_KEY);
      url.searchParams.set('type', 'text');
      url.searchParams.set('number', cleanPhone);
      url.searchParams.set('senderid', process.env.BULKSMSBD_SENDER_ID);
      url.searchParams.set('message', message);
      await fetch(url.toString());
      return { delivered: true, provider: 'bulksmsbd' };
    } catch {
      // fall through
    }
  }

  // Optional generic SMS webhook (set SMS_WEBHOOK_URL in env)
  if (process.env.SMS_WEBHOOK_URL) {
    try {
      await fetch(process.env.SMS_WEBHOOK_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ to: cleanPhone, message, token }),
      });
      return { delivered: true, provider: 'webhook' };
    } catch {
      // fall through
    }
  }

  // Free Textbelt fallback if enabled via TEXTBELT_KEY (default 'textbelt' gives 1 free SMS/day)
  if (process.env.TEXTBELT_KEY) {
    try {
      await fetch('https://textbelt.com/text', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: cleanPhone, message, key: process.env.TEXTBELT_KEY }),
      });
      return { delivered: true, provider: 'textbelt' };
    } catch {
      // fall through
    }
  }

  console.log(`[TwoStrangers SMS] Token ${token} queued for ${cleanPhone}`);
  return { delivered: true, provider: 'queued' };
}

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

  // eKYC Face + NID/Passport Verification Submission (issues personal SMS verification token)
  router.post('/verification/submit', async (req, res) => {
    const {
      deviceId,
      docType = 'nid',
      docNumber,
      phoneNumber,
      detectedGender,
      genderConfidence,
      estimatedAge,
      livenessScore,
      challenges,
      descriptor,
      selfieDataUrl,
      docFrontDataUrl,
      docBackDataUrl,
      method = 'ekyc_face_doc',
    } = req.body || {};

    if (!deviceId) return res.status(400).json({ error: 'deviceId is required' });

    const cleanDocType = String(docType).toLowerCase() === 'passport' ? 'passport' : 'nid';
    const cleanDocNum = String(docNumber || '').trim();
    const cleanPhone = String(phoneNumber || '').trim();

    if (cleanDocNum.length < 5) {
      return res.status(400).json({
        error: `Please enter a valid ${cleanDocType === 'nid' ? 'NID' : 'Passport'} number.`,
      });
    }
    if (cleanPhone.replace(/\D/g, '').length < 10) {
      return res.status(400).json({ error: 'Please enter a valid mobile number (e.g. 01XXXXXXXXX).' });
    }
    if (!docFrontDataUrl) {
      return res.status(400).json({
        error: `Please upload/capture your ${cleanDocType === 'nid' ? 'NID Front' : 'Passport'} photo.`,
      });
    }
    if (!selfieDataUrl) {
      return res.status(400).json({ error: 'Please complete the live face scan / selfie step.' });
    }

    const normalizedGender =
      String(detectedGender || '').toLowerCase() === 'female' ? 'female' : 'male';
    const ageNum = Math.max(18, Math.min(80, Math.round(Number(estimatedAge || 22))));
    const conf = Math.max(0.5, Math.min(0.99, Number(genderConfidence || 0.92)));
    const liveness = Math.max(0.5, Math.min(1.0, Number(livenessScore || 0.95)));

    getOrCreateUser(deviceId);
    const now = new Date().toISOString();

    const selfieUrl = saveBase64Image(selfieDataUrl, `selfie-${deviceId.slice(0, 10)}`);
    const docFrontUrl = saveBase64Image(docFrontDataUrl, `${cleanDocType}-front-${deviceId.slice(0, 10)}`);
    const docBackUrl = saveBase64Image(docBackDataUrl, `${cleanDocType}-back-${deviceId.slice(0, 10)}`);

    const descriptorHash = crypto
      .createHash('sha256')
      .update(JSON.stringify(descriptor || [deviceId, normalizedGender, ageNum, cleanDocNum]))
      .digest('hex')
      .slice(0, 32);

    // Generate unique 6-digit personal token (never equals universal 1010)
    let personalToken = '';
    do {
      personalToken = String(crypto.randomInt(100000, 999999));
    } while (personalToken === UNIVERSAL_TEMP_TOKEN);

    const verifId = uuidv4();
    db.prepare(
      `INSERT INTO verifications (
        id, user_id, status, detected_gender, gender_confidence, estimated_age,
        liveness_score, challenges_json, face_descriptor_hash, selfie_url,
        doc_type, doc_number, phone_number, doc_front_url, doc_back_url,
        verification_token, token_used, method, created_at
      ) VALUES (?, ?, 'pending_token', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
    ).run(
      verifId,
      deviceId,
      normalizedGender,
      conf,
      ageNum,
      liveness,
      JSON.stringify(Array.isArray(challenges) ? challenges : ['center', 'liveness', 'doc_match']),
      descriptorHash,
      selfieUrl,
      cleanDocType,
      cleanDocNum,
      cleanPhone,
      docFrontUrl,
      docBackUrl,
      personalToken,
      method,
      now
    );

    const smsResult = await dispatchSmsToken(cleanPhone, personalToken);
    const maskedPhone =
      cleanPhone.length > 4
        ? `${cleanPhone.slice(0, 3)}****${cleanPhone.slice(-3)}`
        : cleanPhone;

    res.json({
      ok: true,
      verificationId: verifId,
      maskedPhone,
      smsProvider: smsResult.provider,
      detectedGender: normalizedGender,
      estimatedAge: ageNum,
      message: `Verification token sent to ${maskedPhone}. Enter the token below to complete permanent verification.`,
    });
  });

  // Complete Verification with Token (1010 = temporary session demo token; personal token = permanent!)
  router.post('/verification/verify-token', (req, res) => {
    const { deviceId, token, genderHint } = req.body || {};
    if (!deviceId || !token) {
      return res.status(400).json({ error: 'Please enter a verification token.' });
    }

    const cleanToken = String(token).trim();
    const user = getOrCreateUser(deviceId);
    const now = new Date().toISOString();

    // Universal temporary demo token: 1010 (resets automatically after session ends)
    if (cleanToken === UNIVERSAL_TEMP_TOKEN) {
      const demoGender =
        String(genderHint || user.verified_gender || 'female').toLowerCase() === 'male'
          ? 'male'
          : 'female';

      db.prepare(
        `UPDATE users
         SET is_verified = 1,
             is_temp_verified = 1,
             verified_at = ?,
             verified_gender = ?,
             estimated_age = COALESCE(estimated_age, 23),
             verification_confidence = COALESCE(verification_confidence, 0.99)
         WHERE id = ?`
      ).run(now, demoGender, deviceId);

      const updated = toPlain(db.prepare('SELECT * FROM users WHERE id = ?').get(deviceId));
      return res.json({
        ok: true,
        temporary: true,
        user: formatUserPublic(updated),
        message: 'Temporary verification activated with token 1010. Resets automatically when session ends.',
      });
    }

    // Real personal post-verification token (Permanent verification!)
    const verif = toPlain(
      db
        .prepare(
          `SELECT * FROM verifications
           WHERE verification_token = ? AND token_used = 0
           ORDER BY created_at DESC LIMIT 1`
        )
        .get(cleanToken)
    );

    if (!verif) {
      return res.status(400).json({
        error: 'Invalid or already used verification token. Verify with NID or Passport to receive your token.',
      });
    }

    db.prepare(
      `UPDATE verifications SET status = 'verified', token_used = 1 WHERE id = ?`
    ).run(verif.id);

    let bonusCredited = 0;
    if (verif.detected_gender === 'female' && (!user.is_verified || user.is_temp_verified)) {
      bonusCredited = 25.0;
      db.prepare(
        `INSERT INTO earnings_ledger (id, user_id, type, amount_bdt, description, status, created_at)
         VALUES (?, ?, 'truelove_bonus', ?, 'Welcome Bonus: Verified Female Chat-to-Earn Unlocked', 'credited', ?)`
      ).run(uuidv4(), deviceId, bonusCredited, now);
    }

    db.prepare(
      `UPDATE users
       SET is_verified = 1,
           is_temp_verified = 0,
           verified_at = ?,
           verified_gender = ?,
           estimated_age = ?,
           verification_confidence = ?,
           face_descriptor_hash = ?,
           selfie_url = COALESCE(?, selfie_url),
           doc_type = ?,
           doc_number = ?,
           phone_number = ?,
           wallet_balance_bdt = ROUND(COALESCE(wallet_balance_bdt, 0) + ?, 2),
           total_earned_bdt = ROUND(COALESCE(total_earned_bdt, 0) + ?, 2)
       WHERE id = ?`
    ).run(
      now,
      verif.detected_gender || 'male',
      verif.estimated_age || 22,
      verif.gender_confidence || 0.94,
      verif.face_descriptor_hash,
      verif.selfie_url,
      verif.doc_type,
      verif.doc_number,
      verif.phone_number,
      bonusCredited,
      bonusCredited,
      deviceId
    );

    const updated = toPlain(db.prepare('SELECT * FROM users WHERE id = ?').get(deviceId));
    return res.json({
      ok: true,
      temporary: false,
      welcomeBonusBdt: bonusCredited,
      user: formatUserPublic(updated),
      message: 'Account permanently verified! All features unlocked.',
    });
  });

  // Reset temporary 1010 verification when session ends
  router.post('/verification/reset-temp', (req, res) => {
    const { deviceId } = req.body || {};
    if (!deviceId) return res.status(400).json({ error: 'deviceId is required' });
    const reset = resetTempVerificationIfActive(deviceId);
    const updated = toPlain(db.prepare('SELECT * FROM users WHERE id = ?').get(deviceId));
    res.json({ ok: true, reset, user: formatUserPublic(updated) });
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

  // Image & Video Upload (Up to 25 MB, Verified Users Only)
  router.post('/uploads/media', (req, res) => {
    uploadMedia.single('media')(req, res, (err) => {
      if (err) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return res.status(413).json({ error: 'File is too large. Maximum allowed size is 25 MB.' });
        }
        return res.status(400).json({ error: err.message || 'Upload failed' });
      }

      const deviceId = req.body?.deviceId;
      if (!deviceId) {
        if (req.file) fs.unlink(req.file.path, () => {});
        return res.status(400).json({ error: 'deviceId is required' });
      }
      const user = toPlain(db.prepare('SELECT is_verified FROM users WHERE id = ?').get(deviceId));
      if (!user?.is_verified) {
        if (req.file) fs.unlink(req.file.path, () => {});
        return res.status(403).json({
          error: 'Account verification is necessary for the safety/security of users on 2 strangers',
        });
      }
      if (!req.file) {
        return res.status(400).json({ error: 'Image or video file is required' });
      }

      const mediaType = req.file.mimetype.startsWith('video/') ? 'video' : 'image';
      res.json({
        ok: true,
        mediaUrl: `/uploads/media/${req.file.filename}`,
        mediaType,
        mimeType: req.file.mimetype,
        size: req.file.size,
        fileName: req.file.originalname,
      });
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
