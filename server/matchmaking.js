import { v4 as uuidv4 } from 'uuid';
import { db, toPlain, formatUserPublic } from './db.js';

export function isBlockedBetween(userA, userB) {
  const now = new Date().toISOString();
  const row = db
    .prepare(
      `SELECT id FROM blocks
       WHERE ((blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?))
         AND expires_at > ?
       LIMIT 1`
    )
    .get(userA, userB, userB, userA, now);
  return Boolean(row);
}

export function computeCompatibility(userA, userB) {
  const pubA = formatUserPublic(userA);
  const pubB = formatUserPublic(userB);
  const setA = new Set((pubA?.trueloveInterests || []).map((i) => i.toLowerCase()));
  const listB = pubB?.trueloveInterests || [];
  const shared = listB.filter((i) => setA.has(i.toLowerCase()));

  let score = 74;
  score += Math.min(20, shared.length * 7);
  if (pubA?.trueloveIntent && pubB?.trueloveIntent && pubA.trueloveIntent === pubB.trueloveIntent) {
    score += 5;
  }
  score = Math.min(99, score);

  const icebreakers = [];
  if (shared.length > 0) {
    icebreakers.push(`You both love ${shared[0]}! What got you into it?`);
  }
  icebreakers.push('What is one small thing that always makes your day better?');
  icebreakers.push('Coffee date or sunset walk in Dhaka?');

  return {
    score,
    sharedInterests: shared,
    icebreakers,
  };
}

export class MatchmakingManager {
  constructor() {
    // Array of waiting queue entries: { socketId, userId, mode, region, genderFilter, country, joinedAt }
    this.queue = [];
    this.pendingFriendInvites = new Map(); // inviteId -> { fromUserId, toUserId, friendCode, createdAt }
  }

  removeUser(userId) {
    this.queue = this.queue.filter((entry) => entry.userId !== userId);
  }

  removeSocket(socketId) {
    this.queue = this.queue.filter((entry) => entry.socketId !== socketId);
  }

  getQueueCount() {
    return this.queue.length;
  }

  findMatch(candidate) {
    // Prevent duplicate entry
    this.removeUser(candidate.userId);

    const candidateUser = toPlain(db.prepare('SELECT * FROM users WHERE id = ?').get(candidate.userId));

    const isVerifiedMode = candidate.mode === 'truelove' || candidate.mode === 'meetngreet' || candidate.mode === 'matrimonial';
    if (isVerifiedMode && !candidateUser?.is_verified) {
      return { error: 'Account verification is necessary for the safety/security of users on 2 strangers' };
    }

    for (let i = 0; i < this.queue.length; i++) {
      const peer = this.queue[i];
      if (peer.userId === candidate.userId) continue;
      if (peer.mode !== candidate.mode) continue;

      // Region compatibility:
      // If either wants 'bangladesh', both must be in 'BD' (or compatible)
      if (candidate.region === 'bangladesh' && peer.country !== 'BD') continue;
      if (peer.region === 'bangladesh' && candidate.country !== 'BD') continue;

      // Block check
      if (isBlockedBetween(candidate.userId, peer.userId)) continue;

      // Verified modes filtering
      const peerUser = toPlain(db.prepare('SELECT * FROM users WHERE id = ?').get(peer.userId));
      if (isVerifiedMode) {
        if (!peerUser?.is_verified) continue;

        const candGender = candidateUser?.verified_gender;
        const peerGender = peerUser?.verified_gender;

        if (candidate.genderFilter === 'opposite' && candGender && peerGender) {
          if (candGender === peerGender) continue;
        }
        if (peer.genderFilter === 'opposite' && candGender && peerGender) {
          if (candGender === peerGender) continue;
        }
        if (candidate.genderFilter === 'female' && peerGender !== 'female') continue;
        if (candidate.genderFilter === 'male' && peerGender !== 'male') continue;
        if (peer.genderFilter === 'female' && candGender !== 'female') continue;
        if (peer.genderFilter === 'male' && candGender !== 'male') continue;
      }

      // Match found! Remove peer from queue
      this.queue.splice(i, 1);

      let compat = null;
      if (candidate.mode === 'truelove' || candidate.mode === 'matrimonial') {
        compat = computeCompatibility(candidateUser, peerUser);
      }

      return {
        matched: true,
        peer,
        peerUser,
        candidateUser,
        compatibility: compat,
      };
    }

    // No match right now; push to queue
    this.queue.push(candidate);
    return { matched: false };
  }

  createSession({ mode, region, userAId, userBId, countryA, countryB, compatibilityScore }) {
    const id = uuidv4();
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO chat_sessions (
        id, mode, region, user_a_id, user_b_id, user_a_country, user_b_country, compatibility_score, started_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, mode, region, userAId, userBId, countryA || 'BD', countryB || 'BD', compatibilityScore || null, now);
    return id;
  }
}
