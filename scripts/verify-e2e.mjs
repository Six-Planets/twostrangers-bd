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
  console.log('[PASS] /api/health', health.data);

  const ts = Date.now();
  const devFemale = `e2e-female-${ts}`;
  const devMale = `e2e-male-${ts}`;
  const devUnv1 = `e2e-unv1-${ts}`;
  const devTemp1010 = `e2e-temp1010-${ts}`;

  for (const id of [devFemale, devMale, devUnv1, devTemp1010]) {
    await jsonReq('/api/user/init', {
      method: 'POST',
      body: JSON.stringify({ deviceId: id, country: 'BD' }),
    });
  }

  // Test 1: Unverified users locked from Matrimonial CV, Token Shop, and 25 MB media upload
  const unvCv = await jsonReq('/api/matrimonial/profile', {
    method: 'PUT',
    body: JSON.stringify({ deviceId: devUnv1, fullName: 'Test', age: 25 }),
  });
  assert.equal(unvCv.status, 403);
  const unvForm = new FormData();
  unvForm.append('deviceId', devUnv1);
  unvForm.append('media', new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' }), 'pic.png');
  const unvUpRes = await fetch(`${BASE}/api/uploads/media`, { method: 'POST', body: unvForm });
  assert.equal(unvUpRes.status, 403);
  console.log('[PASS] Unverified users locked from Matrimonial CV & 25MB Media upload');

  // Test 2: NID + Passport eKYC -> Personal Permanent Tokens
  await jsonReq('/api/verification/submit', {
    method: 'POST',
    body: JSON.stringify({
      deviceId: devFemale,
      docType: 'nid',
      docNumber: '1998261098765',
      phoneNumber: '01712345678',
      detectedGender: 'female',
      genderConfidence: 0.96,
      estimatedAge: 23,
      selfieDataUrl: TINY_PNG,
      docFrontDataUrl: TINY_PNG,
    }),
  });
  await jsonReq('/api/verification/submit', {
    method: 'POST',
    body: JSON.stringify({
      deviceId: devMale,
      docType: 'passport',
      docNumber: 'A09876543',
      phoneNumber: '01812345678',
      detectedGender: 'male',
      genderConfidence: 0.94,
      estimatedAge: 26,
      selfieDataUrl: TINY_PNG,
      docFrontDataUrl: TINY_PNG,
    }),
  });

  const ov1 = await jsonReq('/api/admin/overview');
  const recF = ov1.data.verifications.find((v) => v.user_id === devFemale);
  const recM = ov1.data.verifications.find((v) => v.user_id === devMale);

  const tokF = await jsonReq('/api/verification/verify-token', {
    method: 'POST',
    body: JSON.stringify({ deviceId: devFemale, token: recF.verification_token }),
  });
  assert.equal(tokF.data.user.isVerified, true);
  assert.equal(tokF.data.user.walletBalanceBdt, 0); // Zero free money out of thin air!

  const tokM = await jsonReq('/api/verification/verify-token', {
    method: 'POST',
    body: JSON.stringify({ deviceId: devMale, token: recM.verification_token }),
  });
  assert.equal(tokM.data.user.isVerified, true);
  console.log('[PASS] NID & Passport permanent verification active with realistic ৳0 starting wallet');

  // Test 3: Meet n Greet — Gender-Specific + Greeting + Paid Priority Token Economy (70% Female / 30% App Profit)
  const sockF = io(BASE, { transports: ['websocket'] });
  const sockM = io(BASE, { transports: ['websocket'] });
  await Promise.all([
    new Promise((r) => {
      sockF.emit('register', { deviceId: devFemale, country: 'BD' });
      sockF.once('registered', r);
    }),
    new Promise((r) => {
      sockM.emit('register', { deviceId: devMale, country: 'BD' });
      sockM.once('registered', r);
    }),
  ]);

  // Female joins Meet n Greet with Paid Chat-to-Earn ON
  const fWaitP = waitForEvent(sockF, 'queue:waiting');
  sockF.emit('queue:join', {
    mode: 'meetngreet',
    region: 'bangladesh',
    genderFilter: 'male',
    greeting: 'Hi! Welcome to Paid Meet n Greet',
    earnerOptIn: true,
  });
  await fWaitP;

  // Male joins FREE Meet n Greet searching Female -> should NOT match Paid Earner for free, should see Paid Boost hint!
  const mFreeWaitP = waitForEvent(sockM, 'queue:waiting');
  sockM.emit('queue:join', {
    mode: 'meetngreet',
    region: 'bangladesh',
    genderFilter: 'female',
    paidPriority: false,
  });
  const mFreeWait = await mFreeWaitP;
  assert.equal(mFreeWait.showPaidBoostHint, true);
  assert.ok(mFreeWait.availablePaidEarners >= 1);

  // Male tries Paid Priority with 0 tokens -> gets tokens:insufficient
  const insP = waitForEvent(sockM, 'tokens:insufficient');
  sockM.emit('queue:join', {
    mode: 'meetngreet',
    region: 'bangladesh',
    genderFilter: 'female',
    paidPriority: true,
    paidTier: 'text',
  });
  await insP;

  // Male purchases 50 Tokens (৳50) via bKash
  const buyRes = await jsonReq('/api/tokens/purchase', {
    method: 'POST',
    body: JSON.stringify({
      deviceId: devMale,
      packageId: 'starter',
      paymentMethod: 'bkash',
      senderNumber: '01812345678',
      trxId: 'BKA998877',
    }),
  });
  assert.equal(buyRes.status, 200);
  assert.equal(buyRes.data.user.tokenBalance, 50);

  // Male now joins Paid Priority Meet n Greet with custom greeting -> Matches Female Earner!
  const matchMP = waitForEvent(sockM, 'chat:matched');
  const matchFP = waitForEvent(sockF, 'chat:matched');
  const earnFP = waitForEvent(sockF, 'earnings:credited');
  const tokUpMP = waitForEvent(sockM, 'tokens:updated');
  const greetMsgP = waitForEvent(sockF, 'chat:message');

  sockM.emit('queue:join', {
    mode: 'meetngreet',
    region: 'bangladesh',
    genderFilter: 'female',
    greeting: 'Assalamu Alaikum! Coffee or tea?',
    paidPriority: true,
    paidTier: 'text',
  });

  const [mMatch, fMatch, fEarn, mTokUp, greetMsg] = await Promise.all([
    matchMP,
    matchFP,
    earnFP,
    tokUpMP,
    greetMsgP,
  ]);
  assert.equal(mMatch.isPaid, true);
  assert.equal(fMatch.paidRole, 'earner');
  assert.equal(mTokUp.tokenBalance, 40); // 50 - 10 Tokens
  assert.equal(fEarn.amountBdt, 7); // 70% of ৳10 = ৳7.00 to Female!
  assert.ok(greetMsg.content.length > 0);

  // Verify App Owner Profit (30% = ৳3.00) recorded in Admin overview!
  const ov2 = await jsonReq('/api/admin/overview');
  const profitRow = ov2.data.platformRevenue.find((r) => r.session_id === mMatch.sessionId);
  assert.equal(profitRow.gross_bdt, 10);
  assert.equal(profitRow.earner_share_bdt, 7);
  assert.equal(profitRow.platform_profit_bdt, 3);
  console.log('[PASS] Meet n Greet Paid Token Economy: 10 Tokens -> ৳7 Female (70%) + ৳3 App Profit (30%) + Greeting!');

  sockM.emit('chat:leave', { sessionId: mMatch.sessionId });

  // Test 4: Real Matrimonial CV / Biodata Matchmaking + Match Score % + Proposals + Private Chat!
  const cvF = await jsonReq('/api/matrimonial/profile', {
    method: 'PUT',
    body: JSON.stringify({
      deviceId: devFemale,
      fullName: 'Nadia Islam',
      age: 23,
      height: `5'4"`,
      maritalStatus: 'Unmarried',
      religion: 'Islam',
      division: 'Dhaka',
      city: 'Dhanmondi',
      education: 'B.Sc in Architecture, BUET',
      profession: 'Architect',
      familyInfo: 'Father retired govt officer, Mother homemaker',
      about: 'Family-oriented, love art and travel',
      partnerAgeMin: 24,
      partnerAgeMax: 30,
      partnerDivision: 'Dhaka',
    }),
  });
  assert.equal(cvF.status, 200);

  const cvM = await jsonReq('/api/matrimonial/profile', {
    method: 'PUT',
    body: JSON.stringify({
      deviceId: devMale,
      fullName: 'Rafi Ahmed',
      age: 26,
      height: `5'9"`,
      maritalStatus: 'Unmarried',
      religion: 'Islam',
      division: 'Dhaka',
      city: 'Uttara',
      education: 'B.Sc in CSE, NSU',
      profession: 'Software Engineer',
      incomeRange: '৳1,20,000 – ৳2,50,000',
      familyInfo: 'Small educated family in Dhaka',
      about: 'Tech enthusiast, calm and respectful',
      partnerAgeMin: 21,
      partnerAgeMax: 26,
      partnerDivision: 'Dhaka',
    }),
  });
  assert.equal(cvM.status, 200);

  // Male browses opposite gender matches -> sees Nadia with high Match Score!
  const browseM = await jsonReq(`/api/matrimonial/matches/${devMale}`);
  const nadiaMatch = browseM.data.matches.find((m) => m.user_id === devFemale);
  assert.ok(nadiaMatch && nadiaMatch.matchScore >= 90);

  // Male sends proposal
  const propRes = await jsonReq('/api/matrimonial/proposals', {
    method: 'POST',
    body: JSON.stringify({
      fromDeviceId: devMale,
      toUserId: devFemale,
      note: 'Assalamu Alaikum, I liked your biodata very much.',
    }),
  });
  assert.equal(propRes.status, 200);
  const propId = propRes.data.proposal.id;

  // Female accepts proposal -> unlocks Private Matrimonial Chat!
  const accRes = await jsonReq(`/api/matrimonial/proposals/${propId}/respond`, {
    method: 'POST',
    body: JSON.stringify({ deviceId: devFemale, action: 'accept' }),
  });
  assert.equal(accRes.status, 200);
  assert.ok(accRes.data.chatSessionId);

  // Both join private matrimonial chat room and exchange message
  sockF.emit('matrimonial:join', { sessionId: accRes.data.chatSessionId });
  sockM.emit('matrimonial:join', { sessionId: accRes.data.chatSessionId });
  const matMsgP = waitForEvent(sockF, 'matrimonial:message');
  sockM.emit('matrimonial:message', {
    sessionId: accRes.data.chatSessionId,
    content: 'Assalamu Alaikum Nadia! Glad we matched.',
  });
  const matMsg = await matMsgP;
  assert.equal(matMsg.content, 'Assalamu Alaikum Nadia! Glad we matched.');
  console.log('[PASS] Matrimonial CV Portal: Biodata -> Match Score (' + nadiaMatch.matchScore + '%) -> Proposal -> Accept -> Private Chat!');

  // Test 5: Universal 1010 temp token resets cleanly on session end
  const tok1010 = await jsonReq('/api/verification/verify-token', {
    method: 'POST',
    body: JSON.stringify({ deviceId: devTemp1010, token: '1010' }),
  });
  assert.equal(tok1010.data.temporary, true);
  assert.equal(tok1010.data.user.isVerified, true);
  const reset1010 = await jsonReq('/api/verification/reset-temp', {
    method: 'POST',
    body: JSON.stringify({ deviceId: devTemp1010 }),
  });
  assert.equal(reset1010.data.user.isVerified, false);
  console.log('[PASS] Universal 1010 temp demo token verified & auto-resets cleanly');

  sockF.disconnect();
  sockM.disconnect();
  console.log('\nALL MEET N GREET (70/30 TOKEN ECONOMY) & MATRIMONIAL CV E2E TESTS PASSED!');
}

run().catch((err) => {
  console.error('E2E FAILED:', err);
  process.exit(1);
});
