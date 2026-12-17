import { io } from 'socket.io-client';
import assert from 'node:assert/strict';

const BASE = 'http://localhost:3001';

async function jsonReq(path, opts = {}) {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
    ...opts,
  });
  const data = await res.json();
  return { status: res.status, data };
}

function waitForEvent(socket, event, timeoutMs = 4000) {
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

  const devFemale = `e2e-female-${Date.now()}`;
  const devMale = `e2e-male-${Date.now()}`;
  const devUnv1 = `e2e-unv1-${Date.now()}`;
  const devUnv2 = `e2e-unv2-${Date.now()}`;

  for (const id of [devFemale, devMale, devUnv1, devUnv2]) {
    await jsonReq('/api/user/init', { method: 'POST', body: JSON.stringify({ deviceId: id, country: 'BD' }) });
  }

  // Test 1: Unverified users can match in Random chat, but calls & voice messages are locked
  const sockU1 = io(BASE, { transports: ['websocket'] });
  const sockU2 = io(BASE, { transports: ['websocket'] });
  await Promise.all([
    new Promise((r) => { sockU1.emit('register', { deviceId: devUnv1, country: 'BD' }); sockU1.once('registered', r); }),
    new Promise((r) => { sockU2.emit('register', { deviceId: devUnv2, country: 'BD' }); sockU2.once('registered', r); }),
  ]);

  const unvTrueloveErr = waitForEvent(sockU1, 'verification:required');
  sockU1.emit('queue:join', { mode: 'truelove', region: 'bangladesh', genderFilter: 'opposite' });
  const tlReq = await unvTrueloveErr;
  assert.ok(tlReq.message.includes('Account verification is necessary'));
  console.log('[PASS] Unverified user blocked from TrueLove with exact verification message');

  const randMatch1 = waitForEvent(sockU1, 'chat:matched');
  const randMatch2 = waitForEvent(sockU2, 'chat:matched');
  sockU1.emit('queue:join', { mode: 'random', region: 'bangladesh' });
  sockU2.emit('queue:join', { mode: 'random', region: 'bangladesh' });
  const [rm1] = await Promise.all([randMatch1, randMatch2]);

  const callLockP = waitForEvent(sockU1, 'verification:required');
  sockU1.emit('call:initiate', { sessionId: rm1.sessionId, callType: 'video' });
  const callLock = await callLockP;
  assert.ok(callLock.message.includes('Account verification is necessary'));

  const voiceLockP = waitForEvent(sockU1, 'verification:required');
  sockU1.emit('chat:voice', { sessionId: rm1.sessionId, audioUrl: '/uploads/voice/test.webm', durationSec: 2 });
  const voiceLock = await voiceLockP;
  assert.ok(voiceLock.message.includes('Account verification is necessary'));
  console.log('[PASS] Unverified users locked from voice calls, video calls, and voice messages');

  sockU1.disconnect();
  sockU2.disconnect();

  // Test 2: Real Face Verification (Female & Male) + TrueLove + Voice/Video Calls + Chat-to-Earn
  const verF = await jsonReq('/api/verification/submit', {
    method: 'POST',
    body: JSON.stringify({
      deviceId: devFemale,
      detectedGender: 'female',
      genderConfidence: 0.96,
      estimatedAge: 23,
      livenessScore: 0.98,
      method: 'live_camera',
    }),
  });
  assert.equal(verF.data.welcomeBonusBdt, 25);

  await jsonReq('/api/verification/submit', {
    method: 'POST',
    body: JSON.stringify({
      deviceId: devMale,
      detectedGender: 'male',
      genderConfidence: 0.94,
      estimatedAge: 25,
      livenessScore: 0.97,
      method: 'selfie_upload',
    }),
  });

  await jsonReq(`/api/user/${devFemale}/truelove`, {
    method: 'PUT',
    body: JSON.stringify({ displayName: 'Nadia', bio: 'Coffee & music', interests: ['Coffee', 'Music'], intent: 'Serious Relationship' }),
  });
  await jsonReq(`/api/user/${devMale}/truelove`, {
    method: 'PUT',
    body: JSON.stringify({ displayName: 'Rafi', bio: 'Tech & coffee', interests: ['Coffee', 'Tech'], intent: 'Serious Relationship' }),
  });

  const sockF = io(BASE, { transports: ['websocket'] });
  const sockM = io(BASE, { transports: ['websocket'] });
  await Promise.all([
    new Promise((r) => { sockF.emit('register', { deviceId: devFemale, country: 'BD' }); sockF.once('registered', r); }),
    new Promise((r) => { sockM.emit('register', { deviceId: devMale, country: 'BD' }); sockM.once('registered', r); }),
  ]);

  const matchFP = waitForEvent(sockF, 'chat:matched');
  const matchMP = waitForEvent(sockM, 'chat:matched');
  sockF.emit('queue:join', { mode: 'truelove', region: 'bangladesh', genderFilter: 'opposite' });
  sockM.emit('queue:join', { mode: 'truelove', region: 'bangladesh', genderFilter: 'opposite' });
  const [matchF] = await Promise.all([matchFP, matchMP]);
  const sessionId = matchF.sessionId;
  console.log('[PASS] Verified TrueLove opposite gender matched! Score:', matchF.compatibility.score);

  const msgP = waitForEvent(sockF, 'chat:message');
  sockM.emit('chat:message', { sessionId, content: 'Hi Nadia! My number is 01712345678' });
  const msg1 = await msgP;
  assert.ok(msg1.content.includes('***'));

  const form = new FormData();
  form.append('audio', new Blob([new Uint8Array([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4])], { type: 'audio/webm' }), 'test.webm');
  const upRes = await fetch(`${BASE}/api/uploads/voice`, { method: 'POST', body: form });
  const upJson = await upRes.json();

  const voiceMsgP = waitForEvent(sockM, 'chat:message');
  sockF.emit('chat:voice', { sessionId, audioUrl: upJson.audioUrl, durationSec: 4, waveform: [30, 60, 80] });
  await voiceMsgP;

  // Test Voice Call -> Upgrade to Video -> SDP Offer/Answer -> End
  const inCallP = waitForEvent(sockF, 'call:incoming');
  sockM.emit('call:initiate', { sessionId, callType: 'voice' });
  const inCall = await inCallP;
  const accP = waitForEvent(sockM, 'call:accepted');
  sockF.emit('call:accept', { callId: inCall.callId });
  await accP;

  const upgP = waitForEvent(sockF, 'call:upgrade_video');
  sockM.emit('call:upgrade_video', { callId: inCall.callId });
  await upgP;

  const offerP = waitForEvent(sockF, 'call:offer');
  sockM.emit('call:offer', { callId: inCall.callId, sdp: { type: 'offer', sdp: 'v=0' } });
  await offerP;

  const endP = waitForEvent(sockM, 'call:ended');
  sockF.emit('call:end', { callId: inCall.callId });
  await endP;
  console.log('[PASS] Verified WebRTC voice -> video upgrade -> SDP -> end');

  const histRes = await jsonReq(`/api/history/session/${sessionId}`);
  assert.ok(histRes.data.messages.length >= 2);
  assert.equal(histRes.data.calls[0].call_type, 'video');
  console.log('[PASS] Full history & upgraded call saved in SQLite');

  sockF.disconnect();
  sockM.disconnect();
  console.log('\nALL ZERO-DEMO E2E CHECKS PASSED!');
}

run().catch((err) => {
  console.error('E2E FAILED:', err);
  process.exit(1);
});
