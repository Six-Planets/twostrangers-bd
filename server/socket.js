import crypto from 'node:crypto';
import { v4 as uuidv4 } from 'uuid';
import {
  db,
  toPlain,
  toPlainList,
  getOrCreateUser,
  formatUserPublic,
  isUserBanned,
} from './db.js';
import { filterMessage, applyStrike } from './filter.js';
import { MatchmakingManager, computeCompatibility } from './matchmaking.js';

// Female Verified Users "Chat to Earn" rates (in BDT)
const EARN_RATES = {
  chat_message: 0.75,     // ৳0.75 per message sent/received in verified active chat
  voice_message: 3.0,     // ৳3.00 per voice message sent/received
  voice_call_min: 5.0,    // ৳5.00 per minute (credited at call end, minimum ৳2.00 for >=10s)
  video_call_min: 10.0,   // ৳10.00 per minute (credited at call end, minimum ৳5.00 for >=10s)
  truelove_bonus: 10.0,   // ৳10.00 TrueLove match engagement bonus (after 4+ msgs)
};

export function creditFemaleEarnings(userId, sessionId, type, amountBdt, description) {
  if (!userId || amountBdt <= 0) return null;
  const user = toPlain(db.prepare('SELECT id, is_verified, verified_gender, wallet_balance_bdt FROM users WHERE id = ?').get(userId));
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

  const updated = toPlain(db.prepare('SELECT wallet_balance_bdt, total_earned_bdt FROM users WHERE id = ?').get(userId));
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
  const activeSessions = new Map(); // sessionId -> { id, mode, region, userA, userB, msgA, msgB, hadFlag, friendOffered, friendVoteA, friendVoteB, trueloveBonusGiven, isDemo, demoBotId }
  const userSessionMap = new Map(); // userId -> sessionId
  const activeCalls = new Map(); // callId -> { id, sessionId, callerId, calleeId, callType, startedAt, answeredAt }

  function emitToUser(userId, event, payload) {
    const sockets = userSockets.get(userId);
    if (!sockets) return;
    for (const sid of sockets) {
      io.to(sid).emit(event, payload);
    }
  }

  function broadcastOnlineCount() {
    // Include realistic base indicator + actual active connected sockets
    const realCount = userSockets.size;
    io.emit('stats:online', {
      realOnline: realCount,
      displayOnline: 25400 + realCount,
    });
  }

  function notifyFriendsPresence(userId, isOnline) {
    const rows = toPlainList(
      db
        .prepare(
          `SELECT friend_code, user_a_id, user_b_id FROM friendships WHERE user_a_id = ? OR user_b_id = ?`
        )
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

  function startSessionBetween(userAId, userBId, { mode, region, compatibility, isDemo = false, demoBotId = null }) {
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
      trueloveBonusGiven: false,
      isDemo,
      demoBotId,
    };

    activeSessions.set(sessionId, sessionState);
    userSessionMap.set(userAId, sessionId);
    if (!isDemo) {
      userSessionMap.set(userBId, sessionId);
    }

    const buildPeerInfo = (self, peer) => {
      const base = {
        country: peer?.country || 'BD',
        isVerified: Boolean(peer?.is_verified),
        verifiedGender: peer?.is_verified ? peer?.verified_gender : null,
      };
      if (mode === 'truelove' || isDemo) {
        return {
          ...base,
          displayName: peer?.display_name || 'Verified Match',
          estimatedAge: peer?.estimated_age || null,
          bio: peer?.truelove_bio || '',
          interests: (() => {
            try {
              return JSON.parse(peer?.truelove_interests || '[]');
            } catch {
              return [];
            }
          })(),
          intent: peer?.truelove_intent || 'Serious Relationship',
        };
      }
      return base;
    };

    emitToUser(userAId, 'chat:matched', {
      sessionId,
      mode,
      region,
      isDemo,
      peer: buildPeerInfo(userA, userB),
      compatibility: compatibility || null,
    });

    if (!isDemo) {
      emitToUser(userBId, 'chat:matched', {
        sessionId,
        mode,
        region,
        isDemo: false,
        peer: buildPeerInfo(userB, userA),
        compatibility: compatibility || null,
      });
    }

    return sessionState;
  }

  function endSession(sessionId, endedByUserId, reason = 'left') {
    const sess = activeSessions.get(sessionId);
    if (!sess) return;

    activeSessions.delete(sessionId);
    if (userSessionMap.get(sess.userA) === sessionId) userSessionMap.delete(sess.userA);
    if (!sess.isDemo && userSessionMap.get(sess.userB) === sessionId) userSessionMap.delete(sess.userB);

    // End any active call in this session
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
    if (!sess.isDemo) {
      emitToUser(peerId, 'chat:ended', { sessionId, reason, bySelf: false });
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

    // Save call event message into chat history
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
    if (!call.callerId.startsWith('demo-') && !call.calleeId.startsWith('demo-')) {
      emitToUser(call.calleeId, 'chat:message', callEventPayload);
    }

    // Credit Chat-to-Earn for answered calls >= 10s
    if (durationSec >= 10) {
      const minutes = Math.max(0.4, durationSec / 60);
      const rate = call.callType === 'video' ? EARN_RATES.video_call_min : EARN_RATES.voice_call_min;
      const amount = Number((minutes * rate).toFixed(2));
      const desc = `${call.callType === 'video' ? 'Video' : 'Voice'} call reward (${durationSec}s)`;

      for (const uid of [call.callerId, call.calleeId]) {
        if (uid.startsWith('demo-')) continue;
        const reward = creditFemaleEarnings(uid, call.sessionId, call.callType === 'video' ? 'video_call' : 'voice_call', amount, desc);
        if (reward) {
          emitToUser(uid, 'earnings:credited', reward);
        }
      }
    }

    emitToUser(call.callerId, 'call:ended', { callId, sessionId: call.sessionId, status, durationSec });
    if (!call.calleeId.startsWith('demo-')) {
      emitToUser(call.calleeId, 'call:ended', { callId, sessionId: call.sessionId, status, durationSec });
    }
    return { callId, durationSec, status };
  }

  function scheduleDemoBotReply(sess, userId, incomingText) {
    if (!sess?.isDemo) return;
    const botId = sess.demoBotId;

    setTimeout(() => {
      if (!activeSessions.has(sess.id)) return;
      emitToUser(userId, 'chat:typing', { sessionId: sess.id, isTyping: true });

      setTimeout(() => {
        if (!activeSessions.has(sess.id)) return;
        emitToUser(userId, 'chat:typing', { sessionId: sess.id, isTyping: false });

        const lower = (incomingText || '').toLowerCase();
        let reply = 'Haha nice! Kemon acho? How is your day going?';
        if (lower.includes('hi') || lower.includes('hello') || lower.includes('hey')) {
          reply = 'Hey! So nice to meet you here on Two Strangers. Where are you chatting from?';
        } else if (lower.includes('kemon') || lower.includes('how are')) {
          reply = 'Ami bhalo achi! Just relaxing with some tea. How about you?';
        } else if (lower.includes('truelove') || lower.includes('love') || lower.includes('date')) {
          reply = 'TrueLove mode is awesome—knowing everyone here is face-verified makes chatting feel so much safer!';
        } else if (lower.includes('voice') || lower.includes('call')) {
          reply = 'You can send a voice note or tap the Voice / Video Call buttons at the top right anytime!';
        } else if (lower.includes('cricket') || lower.includes('music') || lower.includes('coffee')) {
          reply = 'Oh I love that too! Honestly could talk about that for hours.';
        }

        const msgId = uuidv4();
        const now = new Date().toISOString();
        db.prepare(
          `INSERT INTO messages (id, session_id, sender_id, type, raw_content, filtered_content, created_at)
           VALUES (?, ?, ?, 'text', ?, ?, ?)`
        ).run(msgId, sess.id, botId, reply, reply, now);

        sess.msgB += 1;
        db.prepare(`UPDATE chat_sessions SET msg_count_b = ? WHERE id = ?`).run(sess.msgB, sess.id);

        emitToUser(userId, 'chat:message', {
          id: msgId,
          sessionId: sess.id,
          senderId: botId,
          type: 'text',
          content: reply,
          reactions: {},
          createdAt: now,
        });

        // Credit female user if verified female chatting with demo stranger
        const earn = creditFemaleEarnings(
          userId,
          sess.id,
          'chat_message',
          EARN_RATES.chat_message,
          'Active chat message reward'
        );
        if (earn) emitToUser(userId, 'earnings:credited', earn);

        // Offer friend card at >= 10 messages each, or earlier in demo at 4 messages
        if (!sess.friendOffered && sess.msgA >= 4 && sess.msgB >= 4) {
          sess.friendOffered = true;
          emitToUser(userId, 'friend:offer', { sessionId: sess.id });
        }
      }, 950);
    }, 350);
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

    socket.on('queue:join', ({ mode = 'random', region = 'worldwide', genderFilter = 'opposite' } = {}) => {
      const userId = socketUsers.get(socket.id);
      if (!userId) return;

      const ban = isUserBanned(userId);
      if (ban.banned) {
        socket.emit('moderation:banned', ban);
        return;
      }

      // End any existing session cleanly
      const oldSessionId = userSessionMap.get(userId);
      if (oldSessionId) {
        endSession(oldSessionId, userId, 'next');
      }

      const user = toPlain(db.prepare('SELECT * FROM users WHERE id = ?').get(userId));
      const result = mm.findMatch({
        socketId: socket.id,
        userId,
        mode,
        region,
        genderFilter,
        country: user?.country || 'BD',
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
        });
      } else {
        socket.emit('queue:waiting', { mode, region, queueSize: mm.getQueueCount() });
      }
    });

    socket.on('queue:demo', ({ mode = 'random', region = 'worldwide' } = {}) => {
      const userId = socketUsers.get(socket.id);
      if (!userId) return;

      const oldSessionId = userSessionMap.get(userId);
      if (oldSessionId) {
        endSession(oldSessionId, userId, 'next');
      }
      mm.removeUser(userId);

      const user = toPlain(db.prepare('SELECT * FROM users WHERE id = ?').get(userId));
      const botId = user?.verified_gender === 'female' ? 'demo-stranger-male' : 'demo-stranger-female';
      const botUser = toPlain(db.prepare('SELECT * FROM users WHERE id = ?').get(botId));
      const compat = mode === 'truelove' ? computeCompatibility(user, botUser) : null;

      startSessionBetween(userId, botId, {
        mode,
        region,
        compatibility: compat,
        isDemo: true,
        demoBotId: botId,
      });
    });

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
      if (!sess.isDemo) {
        emitToUser(sess.userB, 'chat:message', payload);
      }

      // Chat-to-Earn for Female Verified Users
      for (const uid of [sess.userA, sess.userB]) {
        if (uid.startsWith('demo-')) continue;
        const earn = creditFemaleEarnings(
          uid,
          sessionId,
          'chat_message',
          EARN_RATES.chat_message,
          'Verified chat message reward'
        );
        if (earn) emitToUser(uid, 'earnings:credited', earn);
      }

      // TrueLove engagement bonus after 4 messages combined
      if (sess.mode === 'truelove' && !sess.trueloveBonusGiven && sess.msgA + sess.msgB >= 4) {
        sess.trueloveBonusGiven = true;
        for (const uid of [sess.userA, sess.userB]) {
          if (uid.startsWith('demo-')) continue;
          const bonus = creditFemaleEarnings(
            uid,
            sessionId,
            'truelove_bonus',
            EARN_RATES.truelove_bonus,
            'TrueLove verified match conversation bonus'
          );
          if (bonus) emitToUser(uid, 'earnings:credited', bonus);
        }
      }

      // "Not strangers anymore?" Friend offer after both send 10 messages (and clean chat)
      if (!sess.isDemo && !sess.friendOffered && !sess.hadFlag && sess.msgA >= 10 && sess.msgB >= 10) {
        sess.friendOffered = true;
        emitToUser(sess.userA, 'friend:offer', { sessionId });
        emitToUser(sess.userB, 'friend:offer', { sessionId });
      }

      if (sess.isDemo) {
        scheduleDemoBotReply(sess, userId, result.filteredText);
      }
    });

    socket.on('chat:voice', ({ sessionId, audioUrl, durationSec, waveform } = {}) => {
      const userId = socketUsers.get(socket.id);
      const sess = activeSessions.get(sessionId);
      if (!userId || !sess || !audioUrl) return;
      if (sess.userA !== userId && sess.userB !== userId) return;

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
      if (!sess.isDemo) {
        emitToUser(sess.userB, 'chat:message', payload);
      }

      // Chat-to-Earn Voice Message Reward for Female Verified Users
      for (const uid of [sess.userA, sess.userB]) {
        if (uid.startsWith('demo-')) continue;
        const earn = creditFemaleEarnings(
          uid,
          sessionId,
          'voice_message',
          EARN_RATES.voice_message,
          'Voice message reward'
        );
        if (earn) emitToUser(uid, 'earnings:credited', earn);
      }

      if (sess.isDemo) {
        scheduleDemoBotReply(sess, userId, 'voice message');
      }
    });

    socket.on('chat:typing', ({ sessionId, isTyping } = {}) => {
      const userId = socketUsers.get(socket.id);
      const sess = activeSessions.get(sessionId);
      if (!userId || !sess || sess.isDemo) return;
      const peerId = sess.userA === userId ? sess.userB : sess.userA;
      emitToUser(peerId, 'chat:typing', { sessionId, isTyping: Boolean(isTyping) });
    });

    socket.on('chat:seen', ({ sessionId, messageId } = {}) => {
      const userId = socketUsers.get(socket.id);
      const sess = activeSessions.get(sessionId);
      if (!userId || !sess) return;
      const now = new Date().toISOString();
      if (messageId) {
        db.prepare(`UPDATE messages SET seen_at = ? WHERE id = ? AND session_id = ?`).run(now, messageId, sessionId);
      }
      if (!sess.isDemo) {
        const peerId = sess.userA === userId ? sess.userB : sess.userA;
        emitToUser(peerId, 'chat:seen', { sessionId, messageId, seenAt: now });
      }
    });

    socket.on('chat:react', ({ sessionId, messageId, emoji } = {}) => {
      const userId = socketUsers.get(socket.id);
      const sess = activeSessions.get(sessionId);
      if (!userId || !sess || !messageId || !emoji) return;

      const msg = toPlain(db.prepare(`SELECT reactions_json FROM messages WHERE id = ? AND session_id = ?`).get(messageId, sessionId));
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
      if (!sess.isDemo) {
        emitToUser(sess.userB, 'chat:reaction', { sessionId, messageId, reactions });
      }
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

    // Friends ("Not strangers anymore?")
    socket.on('friend:respond', ({ sessionId, accept } = {}) => {
      const userId = socketUsers.get(socket.id);
      const sess = activeSessions.get(sessionId);
      if (!userId || !sess) return;

      if (sess.isDemo) {
        if (accept) {
          const friendCode = 'FR-' + crypto.randomBytes(3).toString('hex').toUpperCase();
          const now = new Date().toISOString();
          db.prepare(
            `INSERT OR IGNORE INTO friendships (id, friend_code, user_a_id, user_b_id, created_at, last_chatted_at)
             VALUES (?, ?, ?, ?, ?, ?)`
          ).run(uuidv4(), friendCode, userId, sess.demoBotId, now, now);
          emitToUser(userId, 'friend:accepted', {
            sessionId,
            friendCode,
            defaultName: 'Nadia (Demo)',
            online: true,
          });
        }
        return;
      }

      if (sess.userA === userId) sess.friendVoteA = Boolean(accept);
      else if (sess.userB === userId) sess.friendVoteB = Boolean(accept);

      if (sess.friendVoteA === true && sess.friendVoteB === true) {
        const pair = [sess.userA, sess.userB].sort();
        const existing = toPlain(
          db
            .prepare(`SELECT * FROM friendships WHERE user_a_id = ? AND user_b_id = ?`)
            .get(pair[0], pair[1])
        );
        const friendCode = existing?.friend_code || 'FR-' + crypto.randomBytes(3).toString('hex').toUpperCase();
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

      if (targetUserId.startsWith('demo-')) {
        const oldSessionId = userSessionMap.get(userId);
        if (oldSessionId) endSession(oldSessionId, userId, 'friend_chat');
        startSessionBetween(userId, targetUserId, {
          mode: 'friend',
          region: 'worldwide',
          isDemo: true,
          demoBotId: targetUserId,
        });
        return;
      }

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

    // Report & Block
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

      // Also block for 30 days & remove friendship if any
      const expiresAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();
      db.prepare(
        `INSERT INTO blocks (id, blocker_id, blocked_id, expires_at, created_at) VALUES (?, ?, ?, ?, ?)`
      ).run(uuidv4(), userId, reportedId, expiresAt, now.toISOString());

      db.prepare(
        `DELETE FROM friendships WHERE (user_a_id = ? AND user_b_id = ?) OR (user_a_id = ? AND user_b_id = ?)`
      ).run(userId, reportedId, reportedId, userId);

      if (!reportedId.startsWith('demo-') && reason !== 'False') {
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

    // WebRTC Voice & Video Call Signaling
    socket.on('call:initiate', ({ sessionId, callType = 'voice' } = {}) => {
      const userId = socketUsers.get(socket.id);
      const sess = activeSessions.get(sessionId);
      if (!userId || !sess) return;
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

      socket.emit('call:outgoing', { callId, sessionId, callType, isDemo: sess.isDemo });

      if (sess.isDemo) {
        // Demo stranger accepts after 1.4s so single-browser testing works smoothly
        setTimeout(() => {
          const c = activeCalls.get(callId);
          if (!c) return;
          c.answeredAt = new Date().toISOString();
          db.prepare(`UPDATE calls SET status = 'active', answered_at = ? WHERE id = ?`).run(c.answeredAt, callId);
          emitToUser(userId, 'call:accepted', { callId, sessionId, callType, isDemo: true });
        }, 1400);
        return;
      }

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
        isDemo: false,
      });
      emitToUser(call.calleeId, 'call:accepted', {
        callId,
        sessionId: call.sessionId,
        callType: call.callType,
        isDemo: false,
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
              // Give a short 6s grace window for refresh/reconnect before closing session
              setTimeout(() => {
                if (!userSockets.has(userId) && userSessionMap.get(userId) === activeSessionId) {
                  endSession(activeSessionId, userId, 'disconnected');
                }
              }, 6000);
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
