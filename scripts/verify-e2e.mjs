import { io } from 'socket.io-client';
import assert from 'node:assert/strict';

const BASE = 'http://localhost:3001';
const TINY_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

async function jsonReq(path, opts = {}) {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
    ...opts,
  });
  const data = await res.json();
  return { status: res.status, data };
}

function waitForEvent(socket, event, timeoutMs = 4500) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`Timeout waiting for ${event}`)), timeoutMs);
    socket.once(event, (payload) => {
      clearTimeout(t);
      resolve(payload);
    });
  });
}

async function run() {
  const health = await jsonReq('/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.ok, true);
  console.log('[PASS] /api/health', health.data);

  const ts = Date.now();
  const devFemale = `e2e-female-${ts}`;
  const devMale = `e2e-male-${ts}`;
  const devUnv1 = `e2e-unv1-${ts}`;
  const devUnv2 = `e2e-unv2-${ts}`;
  const devTemp1010 = `e2e-temp1010-${ts}`;

  for (const id of [devFemale, devMale, devUnv1, devUnv2, devTemp1010]) {
    await jsonReq('/api/user/init', {
      method: 'POST',
      body: JSON.stringify({ deviceId: id, country: 'BD' }),
    });
  }

  // Test 1: Unverified users locked from voice calls, video calls, voice msgs, media upload, and Meet n Greet / Matrimonial
  const sockU1 = io(BASE, { transports: ['websocket'] });
  const sockU2 = io(BASE, { transports: ['websocket'] });
  await Promise.all([
    new Promise((r) => {
      sockU1.emit('register', { deviceId: devUnv1, country: 'BD' });
      sockU1.once('registered', r);
    }),
    new Promise((r) => {
      sockU2.emit('register', { deviceId: devUnv2, country: 'BD' });
      sockU2.once('registered', r);
    }),
  ]);

  const unvMeetErr = waitForEvent(sockU1, 'verification:required');
  sockU1.emit('queue:join', { mode: 'meetngreet', region: 'bangladesh' });
  const mReq = await unvMeetErr;
  assert.ok(mReq.message.includes('Account verification is necessary'));

  const randMatch1 = waitForEvent(sockU1, 'chat:matched');
  const randMatch2 = waitForEvent(sockU2, 'chat:matched');
  sockU1.emit('queue:join', { mode: 'random', region: 'bangladesh' });
  sockU2.emit('queue:join', { mode: 'random', region: 'bangladesh' });
  const [rm1] = await Promise.all([randMatch1, randMatch2]);

  const callLockP = waitForEvent(sockU1, 'verification:required');
  sockU1.emit('call:initiate', { sessionId: rm1.sessionId, callType: 'video' });
  await callLockP;

  const voiceLockP = waitForEvent(sockU1, 'verification:required');
  sockU1.emit('chat:voice', { sessionId: rm1.sessionId, audioUrl: '/uploads/voice/test.webm', durationSec: 2 });
  await voiceLockP;

  const mediaLockP = waitForEvent(sockU1, 'verification:required');
  sockU1.emit('chat:media', { sessionId: rm1.sessionId, mediaUrl: '/uploads/media/test.png', mediaType: 'image' });
  await mediaLockP;

  // Unverified REST media upload must return 403
  const unvForm = new FormData();
  unvForm.append('deviceId', devUnv1);
  unvForm.append('media', new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' }), 'pic.png');
  const unvUpRes = await fetch(`${BASE}/api/uploads/media`, { method: 'POST', body: unvForm });
  assert.equal(unvUpRes.status, 403);
  console.log('[PASS] Unverified users locked from calls, voice notes, 25MB media upload & Meet n Greet');

  sockU1.disconnect();
  sockU2.disconnect();

  // Test 2: Real eKYC (NID + Face for Female, Passport + Face for Male) -> SMS Token -> Permanent Verification
  const subF = await jsonReq('/api/verification/submit', {
    method: 'POST',
    body: JSON.stringify({
      deviceId: devFemale,
      docType: 'nid',
      docNumber: '1998261098765',
      phoneNumber: '01712345678',
      detectedGender: 'female',
      genderConfidence: 0.96,
      estimatedAge: 23,
      livenessScore: 0.98,
      selfieDataUrl: TINY_PNG,
      docFrontDataUrl: TINY_PNG,
      docBackDataUrl: TINY_PNG,
    }),
  });
  assert.equal(subF.status, 200);
  assert.equal(subF.data.ok, true);

  const subM = await jsonReq('/api/verification/submit', {
    method: 'POST',
    body: JSON.stringify({
      deviceId: devMale,
      docType: 'passport',
      docNumber: 'A09876543',
      phoneNumber: '01812345678',
      detectedGender: 'male',
      genderConfidence: 0.94,
      estimatedAge: 25,
      livenessScore: 0.97,
      selfieDataUrl: TINY_PNG,
      docFrontDataUrl: TINY_PNG,
    }),
  });
  assert.equal(subM.status, 200);

  // Pull issued personal tokens from admin overview (same SQLite record SMS sent)
  const adminOverview = await jsonReq('/api/admin/overview');
  const recF = adminOverview.data.verifications.find((v) => v.user_id === devFemale);
  const recM = adminOverview.data.verifications.find((v) => v.user_id === devMale);
  assert.ok(recF?.verification_token && recF.verification_token !== '1010');
  assert.ok(recM?.verification_token && recM.verification_token !== '1010');

  // Verify Female with her personal NID token -> Permanent + ৳25 bonus
  const tokF = await jsonReq('/api/verification/verify-token', {
    method: 'POST',
    body: JSON.stringify({ deviceId: devFemale, token: recF.verification_token }),
  });
  assert.equal(tokF.status, 200);
  assert.equal(tokF.data.temporary, false);
  assert.equal(tokF.data.welcomeBonusBdt, 25);
  assert.equal(tokF.data.user.isVerified, true);
  assert.equal(tokF.data.user.isTempVerified, false);

  // Reusing personal token must fail
  const reuseF = await jsonReq('/api/verification/verify-token', {
    method: 'POST',
    body: JSON.stringify({ deviceId: devMale, token: recF.verification_token }),
  });
  assert.equal(reuseF.status, 400);

  // Verify Male with his personal Passport token -> Permanent
  const tokM = await jsonReq('/api/verification/verify-token', {
    method: 'POST',
    body: JSON.stringify({ deviceId: devMale, token: recM.verification_token }),
  });
  assert.equal(tokM.status, 200);
  assert.equal(tokM.data.temporary, false);
  assert.equal(tokM.data.user.isVerified, true);
  console.log('[PASS] Real NID & Passport + Face eKYC -> unique SMS tokens -> Permanent verification');

  // Test 3: Universal Demo Token 1010 -> Temporary Verification -> Unlocks 25 MB media sharing -> Resets after session ends!
  const tok1010 = await jsonReq('/api/verification/verify-token', {
    method: 'POST',
    body: JSON.stringify({ deviceId: devTemp1010, token: '1010' }),
  });
  assert.equal(tok1010.status, 200);
  assert.equal(tok1010.data.temporary, true);
  assert.equal(tok1010.data.user.isVerified, true);
  assert.equal(tok1010.data.user.isTempVerified, true);

  // Verified user uploads an image via POST /api/uploads/media
  const mediaForm = new FormData();
  mediaForm.append('deviceId', devTemp1010);
  mediaForm.append('media', new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], { type: 'image/png' }), 'photo.png');
  const mediaUpRes = await fetch(`${BASE}/api/uploads/media`, { method: 'POST', body: mediaForm });
  const mediaUpJson = await mediaUpRes.json();
  assert.equal(mediaUpRes.status, 200);
  assert.equal(mediaUpJson.mediaType, 'image');
  assert.ok(mediaUpJson.mediaUrl.startsWith('/uploads/media/'));

  const sockTemp = io(BASE, { transports: ['websocket'] });
  const sockM = io(BASE, { transports: ['websocket'] });
  await Promise.all([
    new Promise((r) => {
      sockTemp.emit('register', { deviceId: devTemp1010, country: 'BD' });
      sockTemp.once('registered', r);
    }),
    new Promise((r) => {
      sockM.emit('register', { deviceId: devMale, country: 'BD' });
      sockM.once('registered', r);
    }),
  ]);

  const m1P = waitForEvent(sockTemp, 'chat:matched');
  const m2P = waitForEvent(sockM, 'chat:matched');
  sockTemp.emit('queue:join', { mode: 'meetngreet', region: 'bangladesh' });
  sockM.emit('queue:join', { mode: 'meetngreet', region: 'bangladesh' });
  const [m1] = await Promise.all([m1P, m2P]);

  // Send image over chat:media
  const recvMediaP = waitForEvent(sockM, 'chat:message');
  sockTemp.emit('chat:media', {
    sessionId: m1.sessionId,
    mediaUrl: mediaUpJson.mediaUrl,
    mediaType: 'image',
    mimeType: 'image/png',
    sizeBytes: mediaUpJson.size,
    fileName: 'photo.png',
  });
  const recvMedia = await recvMediaP;
  assert.equal(recvMedia.type, 'image');
  assert.equal(recvMedia.mediaUrl, mediaUpJson.mediaUrl);

  // End chat session -> 1010 temporary user MUST automatically reset to unverified, while permanent user STAYS verified!
  const resetEventP = waitForEvent(sockTemp, 'verification:reset');
  sockTemp.emit('chat:leave', { sessionId: m1.sessionId });
  const resetPayload = await resetEventP;
  assert.equal(resetPayload.user.isVerified, false);
  assert.equal(resetPayload.user.isTempVerified, false);

  const checkTempAfter = await jsonReq(`/api/user/${devTemp1010}`);
  assert.equal(checkTempAfter.data.user.isVerified, false);
  const checkMaleAfter = await jsonReq(`/api/user/${devMale}`);
  assert.equal(checkMaleAfter.data.user.isVerified, true);
  assert.equal(checkMaleAfter.data.user.isTempVerified, false);
  console.log('[PASS] Universal 1010 token unlocked Meet n Greet + 25MB media & auto-reset on session end; permanent user stayed verified!');

  // Verify saved media exists in SQLite chat history
  const histRes = await jsonReq(`/api/history/session/${m1.sessionId}`);
  assert.ok(histRes.data.messages.some((m) => m.type === 'image' && m.media_url === mediaUpJson.mediaUrl));
  console.log('[PASS] Media message permanently saved in SQLite chat history');

  sockTemp.disconnect();
  sockM.disconnect();
  console.log('\nALL eKYC, TOKEN (1010 TEMP vs PERMANENT) & 25MB MEDIA E2E CHECKS PASSED!');
}

run().catch((err) => {
  console.error('E2E FAILED:', err);
  process.exit(1);
});
