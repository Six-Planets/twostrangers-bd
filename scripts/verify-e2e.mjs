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
  // 1. Health check
  const health = await jsonReq('/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.ok, true);
  console.log('[PASS] /api/health', health.data);

  // 2. Initialize 2 users & test Face Verification (Female & Male)
  const devFemale = `e2e-female-${Date.now()}`;
  const devMale = `e2e-male-${Date.now()}`;
  const devUnverified = `e2e-unverified-${Date.now()}`;

  await jsonReq('/api/user/init', { method: 'POST', body: JSON.stringify({ deviceId: devFemale, country: 'BD' }) });
  await jsonReq('/api/user/init', { method: 'POST', body: JSON.stringify({ deviceId: devMale, country: 'BD' }) });
  await jsonReq('/api/user/init', { method: 'POST', body: JSON.stringify({ deviceId: devUnverified, country: 'BD' }) });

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
  assert.equal(verF.data.ok, true);
  assert.equal(verF.data.user.isVerified, true);
  assert.equal(verF.data.user.verifiedGender, 'female');
  assert.equal(verF.data.welcomeBonusBdt, 25);
  console.log('[PASS] Female Face Verification + ৳25 Welcome Bonus');

  const verM = await jsonReq('/api/verification/submit', {
    method: 'POST',
    body: JSON.stringify({
      deviceId: devMale,
      detectedGender: 'male',
      genderConfidence: 0.94,
      estimatedAge: 25,
      livenessScore: 0.97,
      method: 'live_camera',
    }),
  });
  assert.equal(verM.data.ok, true);
  assert.equal(verM.data.user.verifiedGender, 'male');
  assert.equal(verM.data.welcomeBonusBdt, 0);
  console.log('[PASS] Male Face Verification');

  // Update TrueLove profiles
  await jsonReq(`/api/user/${devFemale}/truelove`, {
    method: 'PUT',
    body: JSON.stringify({ displayName: 'Nadia', bio: 'Coffee & music', interests: ['Coffee', 'Music'], intent: 'Serious Relationship' }),
  });
  await jsonReq(`/api/user/${devMale}/truelove`, {
    method: 'PUT',
    body: JSON.stringify({ displayName: 'Rafi', bio: 'Tech & coffee', interests: ['Coffee', 'Tech'], intent: 'Serious Relationship' }),
  });

  // 3. Connect sockets & verify unverified user is blocked from TrueLove
  const sockF = io(BASE, { transports: ['websocket'] });
  const sockM = io(BASE, { transports: ['websocket'] });
  const sockU = io(BASE, { transports: ['websocket'] });

  await Promise.all([
    new Promise((r) => { sockF.emit('register', { deviceId: devFemale, country: 'BD' }); sockF.once('registered', r); }),
    new Promise((r) => { sockM.emit('register', { deviceId: devMale, country: 'BD' }); sockM.once('registered', r); }),
    new Promise((r) => { sockU.emit('register', { deviceId: devUnverified, country: 'BD' }); sockU.once('registered', r); }),
  ]);

  const errPromise = waitForEvent(sockU, 'queue:error');
  sockU.emit('queue:join', { mode: 'truelove', region: 'bangladesh', genderFilter: 'opposite' });
  const qErr = await errPromise;
  assert.ok(qErr.message.includes('Face Verification'));
  console.log('[PASS] Unverified user blocked from TrueLove mode');

  // 4. TrueLove opposite verified gender matching
  const matchFPromise = waitForEvent(sockF, 'chat:matched');
  const matchMPromise = waitForEvent(sockM, 'chat:matched');
  sockF.emit('queue:join', { mode: 'truelove', region: 'bangladesh', genderFilter: 'opposite' });
  sockM.emit('queue:join', { mode: 'truelove', region: 'bangladesh', genderFilter: 'opposite' });

  const [matchF, matchM] = await Promise.all([matchFPromise, matchMPromise]);
  assert.equal(matchF.sessionId, matchM.sessionId);
  assert.equal(matchF.mode, 'truelove');
  assert.ok(matchF.compatibility.score >= 74);
  console.log('[PASS] TrueLove opposite verified gender matched! Score:', matchF.compatibility.score);

  const sessionId = matchF.sessionId;

  // 5. Text message + PII redaction + reaction + seen + Chat-to-Earn
  const msgPromise = waitForEvent(sockF, 'chat:message');
  sockM.emit('chat:message', { sessionId, content: 'Hi Nadia! Call me at 01712345678' });
  const msg1 = await msgPromise;
  assert.ok(msg1.content.includes('***'));
  assert.equal(msg1.hadPiiRedacted, true);
  assert.ok(msg1.safetyNote.includes('contact details'));
  console.log('[PASS] PII phone number redacted to *** with safety note');

  const reactPromise = waitForEvent(sockM, 'chat:reaction');
  sockF.emit('chat:react', { sessionId, messageId: msg1.id, emoji: '❤️' });
  const reactEv = await reactPromise;
  assert.equal(reactEv.reactions[devFemale], '❤️');

  const seenPromise = waitForEvent(sockM, 'chat:seen');
  sockF.emit('chat:seen', { sessionId, messageId: msg1.id });
  await seenPromise;
  console.log('[PASS] Reaction & Seen receipt delivered');

  // 6. Voice upload + chat:voice
  const form = new FormData();
  form.append('audio', new Blob([new Uint8Array([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4])], { type: 'audio/webm' }), 'test.webm');
  const upRes = await fetch(`${BASE}/api/uploads/voice`, { method: 'POST', body: form });
  const upJson = await upRes.json();
  assert.equal(upJson.ok, true);
  assert.ok(upJson.audioUrl.startsWith('/uploads/voice/'));

  const voiceMsgPromise = waitForEvent(sockM, 'chat:message');
  sockF.emit('chat:voice', { sessionId, audioUrl: upJson.audioUrl, durationSec: 4, waveform: [30, 60, 80] });
  const voiceMsg = await voiceMsgPromise;
  assert.equal(voiceMsg.type, 'voice');
  console.log('[PASS] Voice message uploaded & delivered:', voiceMsg.audioUrl);

  // 7. WebRTC call signaling + DB call log
  const incomingCallP = waitForEvent(sockF, 'call:incoming');
  sockM.emit('call:initiate', { sessionId, callType: 'video' });
  const incoming = await incomingCallP;
  const acceptedP = waitForEvent(sockM, 'call:accepted');
  sockF.emit('call:accept', { callId: incoming.callId });
  await acceptedP;
  const endedP = waitForEvent(sockM, 'call:ended');
  sockF.emit('call:end', { callId: incoming.callId });
  await endedP;
  console.log('[PASS] WebRTC call signaling (initiate -> accept -> end)');

  // 8. Verify Female Verified Chat-to-Earn balance & withdrawal
  const earnRes = await jsonReq(`/api/earnings/${devFemale}`);
  assert.equal(earnRes.data.eligible, true);
  assert.ok(earnRes.data.walletBalanceBdt >= 28.75); // 25 welcome + 0.75 msg + 3.00 voice
  const withdrawRes = await jsonReq(`/api/earnings/${devFemale}/withdraw`, {
    method: 'POST',
    body: JSON.stringify({ amountBdt: 15, payoutMethod: 'bKash', payoutAccount: '01700000000' }),
  });
  assert.equal(withdrawRes.data.ok, true);
  console.log('[PASS] Female Chat-to-Earn credited & bKash payout requested! Remaining:', withdrawRes.data.walletBalanceBdt);

  // 9. Verify full chat history saved in SQLite
  const histRes = await jsonReq(`/api/history/${devFemale}`);
  assert.ok(histRes.data.sessions.some((s) => s.id === sessionId));
  const sessRes = await jsonReq(`/api/history/session/${sessionId}`);
  assert.ok(sessRes.data.messages.length >= 2);
  assert.ok(sessRes.data.calls.length >= 1);
  console.log('[PASS] Saved SQLite chat history verified:', sessRes.data.messages.length, 'messages,', sessRes.data.calls.length, 'calls');

  // 10. Feedback, Help & Admin endpoints
  const fb = await jsonReq('/api/feedback', { method: 'POST', body: JSON.stringify({ category: 'An idea', choice: 'Voice messages', comment: 'Great!' }) });
  assert.equal(fb.data.ok, true);
  const help = await jsonReq('/api/help', { method: 'POST', body: JSON.stringify({ type: 'contact', topic: 'General question', message: 'Hello', email: 'test@example.com' }) });
  assert.equal(help.data.ok, true);
  const admin = await jsonReq('/api/admin/overview');
  assert.ok(admin.data.counts.sessions >= 1);
  console.log('[PASS] Feedback, Help, and Admin DB Explorer verified');

  sockF.disconnect();
  sockM.disconnect();
  sockU.disconnect();
  console.log('\nALL E2E CHECKS PASSED!');
}

run().catch((err) => {
  console.error('E2E FAILED:', err);
  process.exit(1);
});
