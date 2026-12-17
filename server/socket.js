import crypto from 'node:crypto';
import { v4 as uuidv4 } from 'uuid';
import {
  db,
  toPlain,
  toPlainList,
  getOrCreateUser,
  formatUserPublic,
  isUserBanned,
  resetTempVerificationIfActive,
  processPaidTokenSplit,
} from './db.js';
import { filterMessage, applyStrike } from './filter.js';
import { MatchmakingManager } from './matchmaking.js';

export const TOKEN_RATES = {
  paid_text_unlock: 10,    // 10 Tokens (৳10) to start Paid Priority Meet n Greet chat (৳7 Female, ৳3 App Profit)
  paid_voice_msg: 5,       // 5 Tokens (৳5) per voice note in Paid session (৳3.50 Female, ৳1.50 App Profit)
  paid_media: 5,           // 5 Tokens (৳5) per photo/video in Paid session (৳3.50 Female, ৳1.50 App Profit)
  paid_voice_call_min: 15, // 15 Tokens/min (৳15) Voice Call in Paid session (৳10.50 Female, ৳4.50 App Profit)
  paid_video_call_min: 25, // 25 Tokens/min (৳25) Video Call in Paid session (৳17.50 Female, ৳7.50 App Profit)
};

const VERIFICATION_REQUIRED_MSG =
  'Account verification is necessary for the safety/security of users on 2 strangers';

export function creditFemaleEarnings(userId, sessionId, type, amountBdt, description) {
  if (!userId || amountBdt <= 0) return null;
  const user = toPlain(
    db.prepare('SELECT id, is_verified, verified_gender, wallet_balance_bdt FROM users WHERE id = ?').get(userId)
  );
  if (!user || !user.is_verified || user.verified_gender !== 'female') return null;

  const rounded = Number(amountBdt.toFixed(2));
  const now = new Date().toISOString();
  const ledgerId = uuidv4();

  db.prepare(
    `INSERT INTO earnings_ledger (id, user_id, session_id, type, amount_bdt, description, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 'credited', ?)`
  ).run(ledgerId, userId, sessionId || null, type, rounded, description, now);

  db.prepare(
    `UPDATE users
     SET wallet_balance_bdt = ROUND(COALESCE(wallet_balance_bdt, 0) + ?, 2),
         total_earned_bdt = ROUND(COALESCE(total_earned_bdt, 0) + ?, 2)
     WHERE id = ?`
  ).run(rounded, rounded, userId);

  const updated = toPlain(
    db.prepare('SELECT wallet_balance_bdt, total_earned_bdt FROM users WHERE id = ?').get(userId)
  );
  return {
    ledgerId,
    type,
    amountBdt: rounded,
    description,
    walletBalanceBdt: updated?.wallet_balance_bdt ?? rounded,
    totalEarnedBdt: updated?.total_earned_bdt ?? rounded,
  };
}

export function initSocketServer(io) {
  const mm = new MatchmakingManager();
  const userSockets = new Map(); // userId -> Set<socketId>
  const socketUsers = new Map(); // socketId -> userId
  const activeSessions = new Map(); // sessionId -> state
  const userSessionMap = new Map(); // userId -> sessionId
  const activeCalls = new Map(); // callId -> callState

  function emitToUser(userId, event, payload) {
    const sockets = userSockets.get(userId);
    if (!sockets) return;
    for (const sid of sockets) {
      io.to(sid).emit(event, payload);
    }
  }

  function broadcastOnlineCount() {
    const realCount = userSockets.size;
    io.emit('stats:online', {
      realOnline: realCount,
      displayOnline: 25400 + realCount,
    });
  }

  function notifyFriendsPresence(userId, isOnline) {
    const rows = toPlainList(
      db
        .prepare(`SELECT friend_code, user_a_id, user_b_id FROM friendships WHERE user_a_id = ? OR user_b_id = ?`)
        .all(userId, userId)
    );
    for (const row of rows) {
      const friendId = row.user_a_id === userId ? row.user_b_id : row.user_a_id;
      emitToUser(friendId, 'friend:presence', {
        friendCode: row.friend_code,
        online: isOnline,
      });
    }
  }

  function getFriendIdsForUser(userId) {
    const rows = toPlainList(
      db
        .prepare(`SELECT friend_code, user_a_id, user_b_id FROM friendships WHERE user_a_id = ? OR user_b_id = ?`)
        .all(userId, userId)
    );
    return rows.map((r) => ({
      friendCode: r.friend_code,
      friendUserId: r.user_a_id === userId ? r.user_b_id : r.user_a_id,
    }));
  }

  function startSessionBetween(
    userAId,
    userBId,
    {
      mode,
      region,
      compatibility,
      isPaid = false,
      payerUserId = null,
      earnerUserId = null,
      paidTier = null,
      greetingA = '',
      greetingB = '',
    }
  ) {
    const userA = toPlain(db.prepare('SELECT * FROM users WHERE id = ?').get(userAId));
    const userB = toPlain(db.prepare('SELECT * FROM users WHERE id = ?').get(userBId));

    const sessionId = mm.createSession({
      mode,
      region,
      userAId,
      userBId,
      countryA: userA?.country || 'BD',
      countryB: userB?.country || 'BD',
      compatibilityScore: compatibility?.score || null,
      isPaid,
      payerUserId,
      earnerUserId,
      paidTier,
    });

    const sessionState = {
      id: sessionId,
      mode,
      region,
      userA: userAId,
      userB: userBId,
      msgA: 0,
      msgB: 0,
      hadFlag: false,
      friendOffered: false,
      friendVoteA: null,
      friendVoteB: null,
      isPaid: Boolean(isPaid),
      payerUserId,
      earnerUserId,
      paidTier,
    };

    activeSessions.set(sessionId, sessionState);
    userSessionMap.set(userAId, sessionId);
    userSessionMap.set(userBId, sessionId);

    // Paid Priority Meet n Greet: charge upfront unlock tokens (70% Female / 30% App Profit)
    if (isPaid && payerUserId && earnerUserId) {
      const split = processPaidTokenSplit({
        payerId: payerUserId,
        earnerId: earnerUserId,
        sessionId,
        tokens: TOKEN_RATES.paid_text_unlock,
        type: 'paid_text_unlock',
        description: `Paid Meet n Greet ${paidTier || 'text'} match unlock (${TOKEN_RATES.paid_text_unlock} tokens)`,
        idGen: uuidv4,
      });
      if (split.ok) {
        emitToUser(payerUserId, 'tokens:updated', {
          tokenBalance: split.payerBalance,
          spent: split.tokensSpent,
          reason: 'Paid Meet n Greet match unlocked',
        });
        if (split.earnerReward) {
          emitToUser(earnerUserId, 'earnings:credited', split.earnerReward);
        }
      }
    }

    const buildPeerInfo = (peer) => ({
      country: peer?.country || 'BD',
      isVerified: Boolean(peer?.is_verified),
      verifiedGender: peer?.is_verified ? peer?.verified_gender : null,
      displayName: peer?.display_name || undefined,
    });

    emitToUser(userAId, 'chat:matched', {
      sessionId,
      mode,
      region,
      isPaid: Boolean(isPaid),
      paidRole: isPaid ? (payerUserId === userAId ? 'payer' : 'earner') : null,
      paidTier: paidTier || null,
      peer: buildPeerInfo(userB),
      compatibility: compatibility || null,
    });

    emitToUser(userBId, 'chat:matched', {
      sessionId,
      mode,
      region,
      isPaid: Boolean(isPaid),
      paidRole: isPaid ? (payerUserId === userBId ? 'payer' : 'earner') : null,
      paidTier: paidTier || null,
      peer: buildPeerInfo(userA),
      compatibility: compatibility || null,
    });

    // Deliver custom Meet n Greet opening greetings automatically
    if (mode === 'meetngreet') {
      const greetings = [
        { uid: userAId, text: String(greetingA || userA?.meet_greeting || '').trim() },
        { uid: userBId, text: String(greetingB || userB?.meet_greeting || '').trim() },
      ];
      for (const g of greetings) {
        if (!g.text) continue;
        const msgId = uuidv4();
        const now = new Date().toISOString();
        const clean = g.text.slice(0, 180);
        db.prepare(
          `INSERT INTO messages (id, session_id, sender_id, type, raw_content, filtered_content, created_at)
           VALUES (?, ?, ?, 'text', ?, ?, ?)`
        ).run(msgId, sessionId, g.uid, clean, clean, now);
        const msgPayload = {
          id: msgId,
          sessionId,
          senderId: g.uid,
          type: 'text',
          content: clean,
          reactions: {},
          createdAt: now,
        };
        emitToUser(userAId, 'chat:message', msgPayload);
        emitToUser(userBId, 'chat:message', msgPayload);
      }
    }

    return sessionState;
  }

  function endSession(sessionId, endedByUserId, reason = 'left') {
    const sess = activeSessions.get(sessionId);
    if (!sess) return;

    activeSessions.delete(sessionId);
    if (userSessionMap.get(sess.userA) === sessionId) userSessionMap.delete(sess.userA);
    if (userSessionMap.get(sess.userB) === sessionId) userSessionMap.delete(sess.userB);

    for (const [callId, call] of activeCalls.entries()) {
      if (call.sessionId === sessionId) {
        finalizeCall(callId, 'ended');
      }
    }

    db.prepare(`UPDATE chat_sessions SET ended_at = ?, end_reason = ? WHERE id = ?`).run(
      new Date().toISOString(),
      reason,
      sessionId
    );

    const peerId = sess.userA === endedByUserId ? sess.userB : sess.userA;
    emitToUser(endedByUserId, 'chat:ended', { sessionId, reason, bySelf: true });
    emitToUser(peerId, 'chat:ended', { sessionId, reason, bySelf: false });

    // Universal 1010 temporary verification resets automatically when the session ends
    for (const uid of [sess.userA, sess.userB]) {
      if (resetTempVerificationIfActive(uid)) {
        const refreshed = toPlain(db.prepare('SELECT * FROM users WHERE id = ?').get(uid));
        emitToUser(uid, 'verification:reset', { user: formatUserPublic(refreshed) });
      }
    }
  }

  function finalizeCall(callId, status = 'ended') {
    const call = activeCalls.get(callId);
    if (!call) return null;
    activeCalls.delete(callId);

    const now = new Date();
    const durationSec = call.answeredAt
      ? Math.max(1, Math.round((now.getTime() - new Date(call.answeredAt).getTime()) / 1000))
      : 0;

    db.prepare(`UPDATE calls SET status = ?, ended_at = ?, duration_sec = ? WHERE id = ?`).run(
      status,
      now.toISOString(),
      durationSec,
      callId
    );

    const eventMsgId = uuidv4();
    const label =
      status === 'declined'
        ? `${call.callType === 'video' ? 'Video' : 'Voice'} call declined`
        : durationSec > 0
          ? `${call.callType === 'video' ? 'Video' : 'Voice'} call ended · ${Math.floor(durationSec / 60)}:${String(durationSec % 60).padStart(2, '0')}`
          : `${call.callType === 'video' ? 'Video' : 'Voice'} call ended`;

    db.prepare(
      `INSERT INTO messages (id, session_id, sender_id, type, raw_content, filtered_content, created_at)
       VALUES (?, ?, ?, 'call_event', ?, ?, ?)`
    ).run(eventMsgId, call.sessionId, call.callerId, label, label, now.toISOString());

    const callEventPayload = {
      id: eventMsgId,
      sessionId: call.sessionId,
      senderId: call.callerId,
      type: 'call_event',
      content: label,
      createdAt: now.toISOString(),
    };
    emitToUser(call.callerId, 'chat:message', callEventPayload);
    emitToUser(call.calleeId, 'chat:message', callEventPayload);

    // Realistic Paid Call Billing: ONLY charged in Paid Meet n Greet sessions (70% Female / 30% App Profit)
    const sess = activeSessions.get(call.sessionId);
    if (durationSec >= 5 && sess?.isPaid && sess.payerUserId && sess.earnerUserId) {
      const billableMins = Math.max(1, Math.ceil(durationSec / 60));
      const rate =
        call.callType === 'video' ? TOKEN_RATES.paid_video_call_min : TOKEN_RATES.paid_voice_call_min;
      const totalTokens = billableMins * rate;
      const desc = `Paid ${call.callType === 'video' ? 'Video' : 'Voice'} call (${billableMins} min · ${totalTokens} tokens)`;
      const split = processPaidTokenSplit({
        payerId: sess.payerUserId,
        earnerId: sess.earnerUserId,
        sessionId: call.sessionId,
        tokens: totalTokens,
        type: call.callType === 'video' ? 'paid_video_call' : 'paid_voice_call',
        description: desc,
        idGen: uuidv4,
      });
      if (split.ok) {
        emitToUser(sess.payerUserId, 'tokens:updated', {
          tokenBalance: split.payerBalance,
          spent: split.tokensSpent,
          reason: desc,
        });
        if (split.earnerReward) {
          emitToUser(sess.earnerUserId, 'earnings:credited', split.earnerReward);
        }
      }
    }

    emitToUser(call.callerId, 'call:ended', { callId, sessionId: call.sessionId, status, durationSec });
    emitToUser(call.calleeId, 'call:ended', { callId, sessionId: call.sessionId, status, durationSec });
    return { callId, durationSec, status };
  }

  io.on('connection', (socket) => {
    socket.on('register', ({ deviceId, country } = {}) => {
      if (!deviceId) return;
      const user = getOrCreateUser(deviceId, country || 'BD');

      socketUsers.set(socket.id, deviceId);
      if (!userSockets.has(deviceId)) {
        userSockets.set(deviceId, new Set());
      }
      userSockets.get(deviceId).add(socket.id);

      const ban = isUserBanned(deviceId);
      socket.emit('registered', {
        user: formatUserPublic(user),
        ban,
        onlineFriends: getFriendIdsForUser(deviceId)
          .filter((f) => userSockets.has(f.friendUserId))
          .map((f) => f.friendCode),
      });

      notifyFriendsPresence(deviceId, true);
      broadcastOnlineCount();
    });

    socket.on(
      'queue:join',
      ({
        mode = 'random',
        region = 'worldwide',
        genderFilter = 'opposite',
        greeting = '',
        paidPriority = false,
        paidTier = 'text',
        earnerOptIn = false,
      } = {}) => {
        const userId = socketUsers.get(socket.id);
        if (!userId) return;

        const ban = isUserBanned(userId);
        if (ban.banned) {
          socket.emit('moderation:banned', ban);
          return;
        }

        const user = toPlain(db.prepare('SELECT * FROM users WHERE id = ?').get(userId));
        if (mode !== 'random' && !user?.is_verified) {
          socket.emit('verification:required', { message: VERIFICATION_REQUIRED_MSG });
          return;
        }

        if (mode === 'meetngreet' && typeof greeting === 'string' && greeting.trim()) {
          db.prepare('UPDATE users SET meet_greeting = ? WHERE id = ?').run(
            greeting.trim().slice(0, 180),
            userId
          );
        }

        const wantsPaid = Boolean(mode === 'meetngreet' && paidPriority);
        if (wantsPaid) {
          const minNeeded =
            paidTier === 'video'
              ? TOKEN_RATES.paid_video_call_min
              : paidTier === 'voice'
                ? TOKEN_RATES.paid_voice_call_min
                : TOKEN_RATES.paid_text_unlock;
          const bal = Number(user?.token_balance || 0);
          if (bal < minNeeded) {
            socket.emit('tokens:insufficient', {
              needed: minNeeded,
              balance: bal,
              paidTier,
              message: `You need at least ${minNeeded} Tokens (৳${minNeeded}) for Paid Priority ${paidTier} matching.`,
            });
            return;
          }
        }

        const femaleEarnerOptIn = Boolean(
          mode === 'meetngreet' &&
            user?.verified_gender === 'female' &&
            (earnerOptIn || user?.paid_earn_enabled)
        );

        const oldSessionId = userSessionMap.get(userId);
        if (oldSessionId) {
          endSession(oldSessionId, userId, 'next');
        }

        const result = mm.findMatch({
          socketId: socket.id,
          userId,
          mode,
          region,
          genderFilter,
          country: user?.country || 'BD',
          greeting: typeof greeting === 'string' ? greeting.trim() : user?.meet_greeting || '',
          paidPriority: wantsPaid,
          paidTier: paidTier || 'text',
          earnerOptIn: femaleEarnerOptIn,
          joinedAt: Date.now(),
        });

        if (result.error) {
          socket.emit('queue:error', { message: result.error });
          return;
        }

        if (result.matched) {
          startSessionBetween(userId, result.peer.userId, {
            mode,
            region,
            compatibility: result.compatibility,
            isPaid: result.isPaid,
            payerUserId: result.payerUserId,
            earnerUserId: result.earnerUserId,
            paidTier: result.paidTier,
            greetingA: greeting || user?.meet_greeting || '',
            greetingB: result.peer.greeting || '',
          });
        } else {
          socket.emit('queue:waiting', {
            mode,
            region,
            queueSize: mm.getQueueCount(),
            availablePaidEarners: result.availablePaidEarners || 0,
            showPaidBoostHint: Boolean(
              mode === 'meetngreet' &&
                !wantsPaid &&
                (genderFilter === 'female' ||
                  (genderFilter === 'opposite' && user?.verified_gender === 'male'))
            ),
          });
        }
      }
    );

    socket.on('queue:leave', () => {
      const userId = socketUsers.get(socket.id);
      if (!userId) return;
      mm.removeUser(userId);
      socket.emit('queue:left');
    });

    socket.on('chat:message', ({ sessionId, content, clientTempId } = {}) => {
      const userId = socketUsers.get(socket.id);
      const sess = activeSessions.get(sessionId);
      if (!userId || !sess) return;
      if (sess.userA !== userId && sess.userB !== userId) return;

      const ban = isUserBanned(userId);
      if (ban.banned) {
        socket.emit('moderation:banned', ban);
        return;
      }

      const totalMsgs = sess.msgA + sess.msgB;
      const result = filterMessage(content, userId, sessionId, totalMsgs);

      if (result.blocked) {
        sess.hadFlag = true;
        socket.emit('chat:blocked', {
          sessionId,
          clientTempId,
          reason: result.reason,
          severity: result.severity,
          strike: result.strike || null,
        });
        if (result.strike?.bannedUntil || result.strike?.isPermanent) {
          endSession(sessionId, userId, 'banned');
          socket.emit('moderation:banned', isUserBanned(userId));
        }
        return;
      }

      const msgId = uuidv4();
      const now = new Date().toISOString();
      db.prepare(
        `INSERT INTO messages (
          id, session_id, sender_id, type, raw_content, filtered_content,
          had_pii_redacted, filter_severity, safety_note, created_at
        ) VALUES (?, ?, ?, 'text', ?, ?, ?, ?, ?, ?)`
      ).run(
        msgId,
        sessionId,
        userId,
        String(content || ''),
        result.filteredText,
        result.hadPii ? 1 : 0,
        result.severity,
        result.safetyNote,
        now
      );

      if (sess.userA === userId) {
        sess.msgA += 1;
        db.prepare(`UPDATE chat_sessions SET msg_count_a = ? WHERE id = ?`).run(sess.msgA, sessionId);
      } else {
        sess.msgB += 1;
        db.prepare(`UPDATE chat_sessions SET msg_count_b = ? WHERE id = ?`).run(sess.msgB, sessionId);
      }

      const payload = {
        id: msgId,
        clientTempId,
        sessionId,
        senderId: userId,
        type: 'text',
        content: result.filteredText,
        hadPiiRedacted: result.hadPii,
        safetyNote: result.safetyNote,
        reactions: {},
        createdAt: now,
      };

      emitToUser(sess.userA, 'chat:message', payload);
      emitToUser(sess.userB, 'chat:message', payload);

      // Realistic economy: Female users ONLY earn from Paid Meet n Greet token sessions (70/30 split).

      if (!sess.friendOffered && !sess.hadFlag && sess.msgA >= 10 && sess.msgB >= 10) {
        sess.friendOffered = true;
        emitToUser(sess.userA, 'friend:offer', { sessionId });
        emitToUser(sess.userB, 'friend:offer', { sessionId });
      }
    });

    socket.on('chat:voice', ({ sessionId, audioUrl, durationSec, waveform } = {}) => {
      const userId = socketUsers.get(socket.id);
      const sess = activeSessions.get(sessionId);
      if (!userId || !sess || !audioUrl) return;
      if (sess.userA !== userId && sess.userB !== userId) return;

      const sender = toPlain(db.prepare('SELECT is_verified FROM users WHERE id = ?').get(userId));
      if (!sender?.is_verified) {
        socket.emit('verification:required', { message: VERIFICATION_REQUIRED_MSG });
        return;
      }

      if (sess.isPaid && sess.payerUserId === userId && sess.earnerUserId) {
        const split = processPaidTokenSplit({
          payerId: sess.payerUserId,
          earnerId: sess.earnerUserId,
          sessionId,
          tokens: TOKEN_RATES.paid_voice_msg,
          type: 'paid_voice_msg',
          description: `Paid voice message (${TOKEN_RATES.paid_voice_msg} tokens)`,
          idGen: uuidv4,
        });
        if (!split.ok) {
          socket.emit('tokens:insufficient', {
            needed: split.needed,
            balance: split.balance,
            paidTier: 'voice',
            message: `Need ${split.needed} Tokens to send voice message in Paid Meet n Greet.`,
          });
          return;
        }
        emitToUser(sess.payerUserId, 'tokens:updated', {
          tokenBalance: split.payerBalance,
          spent: split.tokensSpent,
          reason: 'Paid voice message',
        });
        if (split.earnerReward) {
          emitToUser(sess.earnerUserId, 'earnings:credited', split.earnerReward);
        }
      }

      const msgId = uuidv4();
      const now = new Date().toISOString();
      const waveformJson = JSON.stringify(Array.isArray(waveform) ? waveform.slice(0, 40) : []);

      db.prepare(
        `INSERT INTO messages (
          id, session_id, sender_id, type, raw_content, filtered_content,
          audio_url, audio_duration_sec, waveform_json, created_at
        ) VALUES (?, ?, ?, 'voice', '[Voice Message]', '[Voice Message]', ?, ?, ?, ?)`
      ).run(msgId, sessionId, userId, audioUrl, Number(durationSec || 1), waveformJson, now);

      if (sess.userA === userId) {
        sess.msgA += 1;
        db.prepare(`UPDATE chat_sessions SET msg_count_a = ? WHERE id = ?`).run(sess.msgA, sessionId);
      } else {
        sess.msgB += 1;
        db.prepare(`UPDATE chat_sessions SET msg_count_b = ? WHERE id = ?`).run(sess.msgB, sessionId);
      }

      const payload = {
        id: msgId,
        sessionId,
        senderId: userId,
        type: 'voice',
        content: '[Voice Message]',
        audioUrl,
        audioDurationSec: Number(durationSec || 1),
        waveform: Array.isArray(waveform) ? waveform.slice(0, 40) : [],
        reactions: {},
        createdAt: now,
      };

      emitToUser(sess.userA, 'chat:message', payload);
      emitToUser(sess.userB, 'chat:message', payload);
    });

    socket.on('chat:media', ({ sessionId, mediaUrl, mediaType, mimeType, size, fileName } = {}) => {
      const userId = socketUsers.get(socket.id);
      const sess = activeSessions.get(sessionId);
      if (!userId || !sess || !mediaUrl) return;
      if (sess.userA !== userId && sess.userB !== userId) return;

      const sender = toPlain(db.prepare('SELECT is_verified FROM users WHERE id = ?').get(userId));
      if (!sender?.is_verified) {
        socket.emit('verification:required', { message: VERIFICATION_REQUIRED_MSG });
        return;
      }

      if (sess.isPaid && sess.payerUserId === userId && sess.earnerUserId) {
        const split = processPaidTokenSplit({
          payerId: sess.payerUserId,
          earnerId: sess.earnerUserId,
          sessionId,
          tokens: TOKEN_RATES.paid_media,
          type: 'paid_media',
          description: `Paid ${mediaType === 'video' ? 'video' : 'photo'} share (${TOKEN_RATES.paid_media} tokens)`,
          idGen: uuidv4,
        });
        if (!split.ok) {
          socket.emit('tokens:insufficient', {
            needed: split.needed,
            balance: split.balance,
            paidTier: 'media',
            message: `Need ${split.needed} Tokens to share media in Paid Meet n Greet.`,
          });
          return;
        }
        emitToUser(sess.payerUserId, 'tokens:updated', {
          tokenBalance: split.payerBalance,
          spent: split.tokensSpent,
          reason: 'Paid media share',
        });
        if (split.earnerReward) {
          emitToUser(sess.earnerUserId, 'earnings:credited', split.earnerReward);
        }
      }

      const type = mediaType === 'video' ? 'video' : 'image';
      const label = type === 'video' ? '[Video]' : '[Image]';
      const msgId = uuidv4();
      const now = new Date().toISOString();

      db.prepare(
        `INSERT INTO messages (
          id, session_id, sender_id, type, raw_content, filtered_content,
          media_url, media_mime, media_size_bytes, media_name, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        msgId,
        sessionId,
        userId,
        type,
        label,
        label,
        mediaUrl,
        mimeType || null,
        Number(size || 0),
        fileName ? String(fileName).slice(0, 120) : null,
        now
      );

      if (sess.userA === userId) {
        sess.msgA += 1;
        db.prepare(`UPDATE chat_sessions SET msg_count_a = ? WHERE id = ?`).run(sess.msgA, sessionId);
      } else {
        sess.msgB += 1;
        db.prepare(`UPDATE chat_sessions SET msg_count_b = ? WHERE id = ?`).run(sess.msgB, sessionId);
      }

      const payload = {
        id: msgId,
        sessionId,
        senderId: userId,
        type,
        content: label,
        mediaUrl,
        mediaMime: mimeType || null,
        mediaSizeBytes: Number(size || 0),
        mediaName: fileName || null,
        reactions: {},
        createdAt: now,
      };

      emitToUser(sess.userA, 'chat:message', payload);
      emitToUser(sess.userB, 'chat:message', payload);
    });

    socket.on('chat:typing', ({ sessionId, isTyping } = {}) => {
      const userId = socketUsers.get(socket.id);
      const sess = activeSessions.get(sessionId);
      if (!userId || !sess) return;
      const peerId = sess.userA === userId ? sess.userB : sess.userA;
      emitToUser(peerId, 'chat:typing', { sessionId, isTyping: Boolean(isTyping) });
    });

    socket.on('chat:seen', ({ sessionId, messageId } = {}) => {
      const userId = socketUsers.get(socket.id);
      const sess = activeSessions.get(sessionId);
      if (!userId || !sess) return;
      const now = new Date().toISOString();
      if (messageId) {
        db.prepare(`UPDATE messages SET seen_at = ? WHERE id = ? AND session_id = ?`).run(
          now,
          messageId,
          sessionId
        );
      }
      const peerId = sess.userA === userId ? sess.userB : sess.userA;
      emitToUser(peerId, 'chat:seen', { sessionId, messageId, seenAt: now });
    });

    socket.on('chat:react', ({ sessionId, messageId, emoji } = {}) => {
      const userId = socketUsers.get(socket.id);
      const sess = activeSessions.get(sessionId);
      if (!userId || !sess || !messageId || !emoji) return;

      const msg = toPlain(
        db.prepare(`SELECT reactions_json FROM messages WHERE id = ? AND session_id = ?`).get(messageId, sessionId)
      );
      if (!msg) return;

      let reactions = {};
      try {
        reactions = JSON.parse(msg.reactions_json || '{}');
      } catch {
        reactions = {};
      }
      if (reactions[userId] === emoji) {
        delete reactions[userId];
      } else {
        reactions[userId] = emoji;
      }

      db.prepare(`UPDATE messages SET reactions_json = ? WHERE id = ?`).run(JSON.stringify(reactions), messageId);
      emitToUser(sess.userA, 'chat:reaction', { sessionId, messageId, reactions });
      emitToUser(sess.userB, 'chat:reaction', { sessionId, messageId, reactions });
    });

    socket.on('chat:next', ({ sessionId } = {}) => {
      const userId = socketUsers.get(socket.id);
      if (!userId) return;
      const targetSessionId = sessionId || userSessionMap.get(userId);
      if (targetSessionId) {
        endSession(targetSessionId, userId, 'next');
      }
    });

    socket.on('chat:leave', ({ sessionId } = {}) => {
      const userId = socketUsers.get(socket.id);
      if (!userId) return;
      const targetSessionId = sessionId || userSessionMap.get(userId);
      if (targetSessionId) {
        endSession(targetSessionId, userId, 'left');
      }
    });

    socket.on('friend:respond', ({ sessionId, accept } = {}) => {
      const userId = socketUsers.get(socket.id);
      const sess = activeSessions.get(sessionId);
      if (!userId || !sess) return;

      if (sess.userA === userId) sess.friendVoteA = Boolean(accept);
      else if (sess.userB === userId) sess.friendVoteB = Boolean(accept);

      if (sess.friendVoteA === true && sess.friendVoteB === true) {
        const pair = [sess.userA, sess.userB].sort();
        const existing = toPlain(
          db.prepare(`SELECT * FROM friendships WHERE user_a_id = ? AND user_b_id = ?`).get(pair[0], pair[1])
        );
        const friendCode =
          existing?.friend_code || 'FR-' + crypto.randomBytes(3).toString('hex').toUpperCase();
        const now = new Date().toISOString();
        if (!existing) {
          db.prepare(
            `INSERT INTO friendships (id, friend_code, user_a_id, user_b_id, created_at, last_chatted_at)
             VALUES (?, ?, ?, ?, ?, ?)`
          ).run(uuidv4(), friendCode, pair[0], pair[1], now, now);
        }
        emitToUser(sess.userA, 'friend:accepted', { sessionId, friendCode, online: true });
        emitToUser(sess.userB, 'friend:accepted', { sessionId, friendCode, online: true });
      }
    });

    socket.on('friend:invite', ({ friendCode } = {}) => {
      const userId = socketUsers.get(socket.id);
      if (!userId || !friendCode) return;
      const row = toPlain(db.prepare(`SELECT * FROM friendships WHERE friend_code = ?`).get(friendCode));
      if (!row) return;
      const targetUserId = row.user_a_id === userId ? row.user_b_id : row.user_a_id;

      if (!userSockets.has(targetUserId)) {
        socket.emit('friend:invite_status', { friendCode, status: 'offline' });
        return;
      }

      const inviteId = uuidv4();
      mm.pendingFriendInvites.set(inviteId, {
        fromUserId: userId,
        toUserId: targetUserId,
        friendCode,
        createdAt: Date.now(),
      });
      emitToUser(targetUserId, 'friend:incoming_invite', { inviteId, friendCode });
      socket.emit('friend:invite_status', { friendCode, status: 'sent' });
    });

    socket.on('friend:invite_accept', ({ inviteId, accept } = {}) => {
      const userId = socketUsers.get(socket.id);
      const invite = mm.pendingFriendInvites.get(inviteId);
      if (!userId || !invite || invite.toUserId !== userId) return;
      mm.pendingFriendInvites.delete(inviteId);

      if (!accept) {
        emitToUser(invite.fromUserId, 'friend:invite_status', {
          friendCode: invite.friendCode,
          status: 'declined',
        });
        return;
      }

      for (const uid of [invite.fromUserId, invite.toUserId]) {
        const old = userSessionMap.get(uid);
        if (old) endSession(old, uid, 'friend_chat');
      }

      db.prepare(`UPDATE friendships SET last_chatted_at = ? WHERE friend_code = ?`).run(
        new Date().toISOString(),
        invite.friendCode
      );

      startSessionBetween(invite.fromUserId, invite.toUserId, {
        mode: 'friend',
        region: 'worldwide',
      });
    });

    socket.on('report:submit', ({ sessionId, reason } = {}) => {
      const userId = socketUsers.get(socket.id);
      const sess = activeSessions.get(sessionId);
      if (!userId || !sess) return;
      const reportedId = sess.userA === userId ? sess.userB : sess.userA;

      const lastMsgs = toPlainList(
        db
          .prepare(
            `SELECT sender_id, type, filtered_content, audio_url, created_at
             FROM messages WHERE session_id = ? ORDER BY created_at DESC LIMIT 50`
          )
          .all(sessionId)
      ).reverse();

      const now = new Date();
      db.prepare(
        `INSERT INTO reports (id, session_id, reporter_id, reported_id, reason, messages_snapshot_json, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 'open', ?)`
      ).run(uuidv4(), sessionId, userId, reportedId, reason || 'Other', JSON.stringify(lastMsgs), now.toISOString());

      const expiresAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();
      db.prepare(
        `INSERT INTO blocks (id, blocker_id, blocked_id, expires_at, created_at) VALUES (?, ?, ?, ?, ?)`
      ).run(uuidv4(), userId, reportedId, expiresAt, now.toISOString());

      db.prepare(
        `DELETE FROM friendships WHERE (user_a_id = ? AND user_b_id = ?) OR (user_a_id = ? AND user_b_id = ?)`
      ).run(userId, reportedId, reportedId, userId);

      if (reason !== 'False') {
        applyStrike(reportedId, 1, `Reported for ${reason}`);
      }

      endSession(sessionId, userId, 'reported');
      socket.emit('report:submitted', { sessionId });
    });

    socket.on('block:submit', ({ sessionId } = {}) => {
      const userId = socketUsers.get(socket.id);
      const sess = activeSessions.get(sessionId);
      if (!userId || !sess) return;
      const blockedId = sess.userA === userId ? sess.userB : sess.userA;
      const now = new Date();
      const expiresAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();

      db.prepare(
        `INSERT INTO blocks (id, blocker_id, blocked_id, expires_at, created_at) VALUES (?, ?, ?, ?, ?)`
      ).run(uuidv4(), userId, blockedId, expiresAt, now.toISOString());

      db.prepare(
        `DELETE FROM friendships WHERE (user_a_id = ? AND user_b_id = ?) OR (user_a_id = ? AND user_b_id = ?)`
      ).run(userId, blockedId, blockedId, userId);

      endSession(sessionId, userId, 'blocked');
    });

    // Real WebRTC Voice & Video Call Signaling (Locked behind Verification)
    socket.on('call:initiate', ({ sessionId, callType = 'voice' } = {}) => {
      const userId = socketUsers.get(socket.id);
      const sess = activeSessions.get(sessionId);
      if (!userId || !sess) return;

      const caller = toPlain(
        db.prepare('SELECT is_verified, token_balance FROM users WHERE id = ?').get(userId)
      );
      if (!caller?.is_verified) {
        socket.emit('verification:required', { message: VERIFICATION_REQUIRED_MSG });
        return;
      }

      if (sess.isPaid && sess.payerUserId === userId) {
        const needed =
          callType === 'video' ? TOKEN_RATES.paid_video_call_min : TOKEN_RATES.paid_voice_call_min;
        const bal = Number(caller.token_balance || 0);
        if (bal < needed) {
          socket.emit('tokens:insufficient', {
            needed,
            balance: bal,
            paidTier: callType,
            message: `Need at least ${needed} Tokens/min for a Paid ${callType} call.`,
          });
          return;
        }
      }

      const calleeId = sess.userA === userId ? sess.userB : sess.userA;
      const callId = uuidv4();
      const now = new Date().toISOString();
      db.prepare(
        `INSERT INTO calls (id, session_id, caller_id, callee_id, call_type, status, started_at)
         VALUES (?, ?, ?, ?, ?, 'ringing', ?)`
      ).run(callId, sessionId, userId, calleeId, callType, now);

      const callObj = {
        id: callId,
        sessionId,
        callerId: userId,
        calleeId,
        callType,
        startedAt: now,
        answeredAt: null,
      };
      activeCalls.set(callId, callObj);

      socket.emit('call:outgoing', { callId, sessionId, callType });
      emitToUser(calleeId, 'call:incoming', {
        callId,
        sessionId,
        callType,
        fromUserId: userId,
      });
    });

    socket.on('call:accept', ({ callId } = {}) => {
      const userId = socketUsers.get(socket.id);
      const call = activeCalls.get(callId);
      if (!userId || !call || call.calleeId !== userId) return;
      call.answeredAt = new Date().toISOString();
      db.prepare(`UPDATE calls SET status = 'active', answered_at = ? WHERE id = ?`).run(call.answeredAt, callId);
      emitToUser(call.callerId, 'call:accepted', {
        callId,
        sessionId: call.sessionId,
        callType: call.callType,
      });
      emitToUser(call.calleeId, 'call:accepted', {
        callId,
        sessionId: call.sessionId,
        callType: call.callType,
      });
    });

    socket.on('call:decline', ({ callId } = {}) => {
      const call = activeCalls.get(callId);
      if (!call) return;
      finalizeCall(callId, 'declined');
    });

    socket.on('call:end', ({ callId } = {}) => {
      const call = activeCalls.get(callId);
      if (!call) return;
      finalizeCall(callId, 'ended');
    });

    socket.on('call:offer', ({ callId, sdp } = {}) => {
      const userId = socketUsers.get(socket.id);
      const call = activeCalls.get(callId);
      if (!userId || !call) return;
      const peerId = call.callerId === userId ? call.calleeId : call.callerId;
      emitToUser(peerId, 'call:offer', { callId, sdp });
    });

    socket.on('call:answer', ({ callId, sdp } = {}) => {
      const userId = socketUsers.get(socket.id);
      const call = activeCalls.get(callId);
      if (!userId || !call) return;
      const peerId = call.callerId === userId ? call.calleeId : call.callerId;
      emitToUser(peerId, 'call:answer', { callId, sdp });
    });

    socket.on('call:ice', ({ callId, candidate } = {}) => {
      const userId = socketUsers.get(socket.id);
      const call = activeCalls.get(callId);
      if (!userId || !call) return;
      const peerId = call.callerId === userId ? call.calleeId : call.callerId;
      emitToUser(peerId, 'call:ice', { callId, candidate });
    });

    socket.on('call:upgrade_video', ({ callId } = {}) => {
      const userId = socketUsers.get(socket.id);
      const call = activeCalls.get(callId);
      if (!userId || !call) return;
      call.callType = 'video';
      db.prepare(`UPDATE calls SET call_type = 'video' WHERE id = ?`).run(callId);
      const peerId = call.callerId === userId ? call.calleeId : call.callerId;
      emitToUser(peerId, 'call:upgrade_video', { callId });
    });

    // Private Matrimonial Chat (only for mutually accepted CV matches!)
    socket.on('matrimonial:join', ({ sessionId } = {}) => {
      const userId = socketUsers.get(socket.id);
      if (!userId || !sessionId) return;
      const sess = toPlain(
        db.prepare(`SELECT * FROM chat_sessions WHERE id = ? AND mode = 'matrimonial'`).get(sessionId)
      );
      if (!sess || (sess.user_a_id !== userId && sess.user_b_id !== userId)) return;
      socket.join(`matrimonial:${sessionId}`);
    });

    socket.on('matrimonial:message', ({ sessionId, content } = {}) => {
      const userId = socketUsers.get(socket.id);
      const cleanText = String(content || '').trim();
      if (!userId || !sessionId || !cleanText) return;
      const sess = toPlain(
        db.prepare(`SELECT * FROM chat_sessions WHERE id = ? AND mode = 'matrimonial'`).get(sessionId)
      );
      if (!sess || (sess.user_a_id !== userId && sess.user_b_id !== userId)) return;

      const msgId = uuidv4();
      const now = new Date().toISOString();
      db.prepare(
        `INSERT INTO messages (id, session_id, sender_id, type, raw_content, filtered_content, created_at)
         VALUES (?, ?, ?, 'text', ?, ?, ?)`
      ).run(msgId, sessionId, userId, cleanText, cleanText, now);

      const payload = {
        id: msgId,
        sessionId,
        senderId: userId,
        type: 'text',
        content: cleanText,
        createdAt: now,
      };
      io.to(`matrimonial:${sessionId}`).emit('matrimonial:message', payload);
      emitToUser(sess.user_a_id, 'matrimonial:message', payload);
      emitToUser(sess.user_b_id, 'matrimonial:message', payload);
    });

    socket.on('disconnect', () => {
      const userId = socketUsers.get(socket.id);
      socketUsers.delete(socket.id);
      mm.removeSocket(socket.id);

      if (userId) {
        const set = userSockets.get(userId);
        if (set) {
          set.delete(socket.id);
          if (set.size === 0) {
            userSockets.delete(userId);
            notifyFriendsPresence(userId, false);
            const activeSessionId = userSessionMap.get(userId);
            if (activeSessionId) {
              setTimeout(() => {
                if (!userSockets.has(userId) && userSessionMap.get(userId) === activeSessionId) {
                  endSession(activeSessionId, userId, 'disconnected');
                }
              }, 6000);
            } else {
              // Reset temporary 1010 verification if user closes tab/session
              resetTempVerificationIfActive(userId);
            }
          }
        }
      }
      broadcastOnlineCount();
    });
  });

  return {
    getOnlineCount: () => userSockets.size,
  };
}
