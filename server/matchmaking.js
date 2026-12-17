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
    // Waiting queue entries:
    // { socketId, userId, mode, region, genderFilter, country, greeting, paidPriority, paidTier, earnerOptIn, joinedAt }
    this.queue = [];
    this.pendingFriendInvites = new Map();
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

  countAvailablePaidEarners(region = 'worldwide') {
    return this.queue.filter((e) => {
      if (e.mode !== 'meetngreet' || !e.earnerOptIn) return false;
      if (region === 'bangladesh' && e.country !== 'BD') return false;
      return true;
    }).length;
  }

  findMatch(candidate) {
    this.removeUser(candidate.userId);

    const candidateUser = toPlain(db.prepare('SELECT * FROM users WHERE id = ?').get(candidate.userId));
    const isVerifiedMode =
      candidate.mode === 'truelove' || candidate.mode === 'meetngreet' || candidate.mode === 'matrimonial';

    if (isVerifiedMode && !candidateUser?.is_verified) {
      return { error: 'Account verification is necessary for the safety/security of users on 2 strangers' };
    }

    const candGender = candidateUser?.verified_gender || null;

    // For Paid Priority male users, prefer Paid Earner female users first
    const orderedIndices = this.queue.map((_, i) => i);
    if (candidate.mode === 'meetngreet' && candidate.paidPriority) {
      orderedIndices.sort((ia, ib) => {
        const ea = this.queue[ia].earnerOptIn ? 0 : 1;
        const eb = this.queue[ib].earnerOptIn ? 0 : 1;
        return ea - eb;
      });
    }

    for (const i of orderedIndices) {
      const peer = this.queue[i];
      if (peer.userId === candidate.userId) continue;
      if (peer.mode !== candidate.mode) continue;

      if (candidate.region === 'bangladesh' && peer.country !== 'BD') continue;
      if (peer.region === 'bangladesh' && candidate.country !== 'BD') continue;
      if (isBlockedBetween(candidate.userId, peer.userId)) continue;

      const peerUser = toPlain(db.prepare('SELECT * FROM users WHERE id = ?').get(peer.userId));
      if (isVerifiedMode) {
        if (!peerUser?.is_verified) continue;

        const peerGender = peerUser?.verified_gender || null;

        // Gender preference enforcement (both sides must agree!)
        if (candidate.genderFilter === 'opposite' && candGender && peerGender && candGender === peerGender) {
          continue;
        }
        if (peer.genderFilter === 'opposite' && candGender && peerGender && candGender === peerGender) {
          continue;
        }
        if (candidate.genderFilter === 'female' && peerGender !== 'female') continue;
        if (candidate.genderFilter === 'male' && peerGender !== 'male') continue;
        if (peer.genderFilter === 'female' && candGender !== 'female') continue;
        if (peer.genderFilter === 'male' && candGender !== 'male') continue;

        // Meet n Greet Paid vs Free Queue matching:
        // Female user with earnerOptIn=true ONLY matches with Male user who enabled paidPriority=true!
        if (candidate.mode === 'meetngreet') {
          if (candidate.earnerOptIn && !peer.paidPriority) continue;
          if (peer.earnerOptIn && !candidate.paidPriority) continue;
        }
      }

      // Match found!
      this.queue.splice(i, 1);

      let isPaid = false;
      let payerUserId = null;
      let earnerUserId = null;
      let paidTier = null;

      if (candidate.mode === 'meetngreet') {
        if (candidate.paidPriority && peer.earnerOptIn) {
          isPaid = true;
          payerUserId = candidate.userId;
          earnerUserId = peer.userId;
          paidTier = candidate.paidTier || 'text';
        } else if (peer.paidPriority && candidate.earnerOptIn) {
          isPaid = true;
          payerUserId = peer.userId;
          earnerUserId = candidate.userId;
          paidTier = peer.paidTier || 'text';
        }
      }

      let compat = null;
      if (candidate.mode === 'truelove') {
        compat = computeCompatibility(candidateUser, peerUser);
      }

      return {
        matched: true,
        peer,
        peerUser,
        candidateUser,
        compatibility: compat,
        isPaid,
        payerUserId,
        earnerUserId,
        paidTier,
      };
    }

    this.queue.push(candidate);
    return {
      matched: false,
      availablePaidEarners:
        candidate.mode === 'meetngreet' ? this.countAvailablePaidEarners(candidate.region) : 0,
    };
  }

  createSession({
    mode,
    region,
    userAId,
    userBId,
    countryA,
    countryB,
    compatibilityScore,
    isPaid = false,
    payerUserId = null,
    earnerUserId = null,
    paidTier = null,
  }) {
    const id = uuidv4();
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO chat_sessions (
        id, mode, region, user_a_id, user_b_id, user_a_country, user_b_country,
        compatibility_score, is_paid, payer_user_id, earner_user_id, paid_tier, started_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      mode,
      region,
      userAId,
      userBId,
      countryA || 'BD',
      countryB || 'BD',
      compatibilityScore || null,
      isPaid ? 1 : 0,
      payerUserId,
      earnerUserId,
      paidTier,
      now
    );
    return id;
  }
}
