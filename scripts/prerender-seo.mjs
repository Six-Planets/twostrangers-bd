import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(__dirname, '..', 'dist', 'client');
const baseHtmlPath = path.join(distDir, 'index.html');
const SITE = 'https://twostrangersbd.vercel.app';

if (!fs.existsSync(baseHtmlPath)) {
  console.error('[prerender-seo] dist/client/index.html not found. Run vite build first.');
  process.exit(1);
}

const baseHtml = fs.readFileSync(baseHtmlPath, 'utf8');

const ROUTES = [
  {
    route: '/2-strangers-bd',
    title: '2 Strangers BD (Two Strangers Bangladesh) — Free Random Chat, Voice & Video Calls',
    description:
      'Use 2 Strangers BD (Two Strangers Bangladesh) to talk to one random stranger with zero signup. Instant text chat, Only Bangladesh filter, voice notes, HD voice & video calls, 25 MB media sharing, Meet n Greet & Matrimonial.',
    h1: '2 Strangers BD (Two Strangers Bangladesh) — Talk to One Random Stranger',
    body: `
      <p>Two Strangers BD (2 Strangers / 2 Strangers BD) connects you one-on-one with a random stranger in Bangladesh or worldwide with no signup required.</p>
      <h2>Features of 2 Strangers BD</h2>
      <ul>
        <li>Free anonymous random text chat — choose Only Bangladesh (Dhaka, Chattogram, Sylhet, Rajshahi, Khulna) or Worldwide.</li>
        <li>Verified HD Audio &amp; Video Calls via WebRTC and waveform Voice Messages.</li>
        <li>Share images and videos up to 25 MB safely after NID or Passport + Face verification.</li>
        <li>Meet n Greet, Matrimonial, Verification Badge, and Chat to Earn (bKash / Nagad) for Female Verified Users.</li>
      </ul>
      <p><a href="/">Start Chatting on Two Strangers BD Now</a> · <a href="/bangladesh-stranger-chat">Bangladesh Stranger Chat</a> · <a href="/bangla-random-chat">বাংলা র‍্যান্ডম চ্যাট</a></p>
    `,
  },
  {
    route: '/bangladesh-stranger-chat',
    title: 'Random Stranger Chat Bangladesh — Anonymous Text, Voice & Video Chat BD',
    description:
      'Meet and chat anonymously with strangers in Bangladesh (Dhaka, Chattogram, Sylhet, Khulna, Rajshahi). Free Bangladesh stranger chat with no login, Only BD matching, voice calls, video calls & verified Meet n Greet.',
    h1: 'Random Stranger Chat in Bangladesh — No Signup, Instant Matching',
    body: `
      <p>Connect instantly with real people across Bangladesh (Dhaka, Chattogram, Sylhet, Rajshahi, Khulna, Barishal, Rangpur, Mymensingh) on Two Strangers BD — zero bots, zero registration.</p>
      <h2>Only Bangladesh Matching &amp; Verified Features</h2>
      <p>Filter matches exclusively to Bangladesh or go Worldwide. Verify your account with NID or Passport to unlock WebRTC audio/video calls, voice notes, 25 MB image/video sharing, Meet n Greet, and Matrimonial.</p>
      <p><a href="/">Join Bangladesh Stranger Chat</a> · <a href="/2-strangers-bd">2 Strangers BD Guide</a> · <a href="/bangla-random-chat">বাংলা স্ট্রেঞ্জার চ্যাট</a></p>
    `,
  },
  {
    route: '/bangla-random-chat',
    title: 'বাংলা র‍্যান্ডম স্ট্রেঞ্জার চ্যাট — টু স্ট্রেঞ্জার্স বিডি (2 Strangers BD)',
    description:
      'টু স্ট্রেঞ্জার্স বিডি (2 Strangers BD) — কোনো সাইনআপ ছাড়াই বাংলাদেশের অচেনা মানুষের সাথে ফ্রি র‍্যান্ডম চ্যাট করুন। টেক্সট চ্যাট, ভয়েস ও ভিডিও কল, ভয়েস মেসেজ, Meet n Greet, Matrimonial ও Chat to Earn।',
    h1: 'বাংলা র‍্যান্ডম স্ট্রেঞ্জার চ্যাট — টু স্ট্রেঞ্জার্স বিডি (2 Strangers BD)',
    body: `
      <p lang="bn">কোনো সাইনআপ ছাড়াই বাংলাদেশের অচেনা মানুষের সাথে ১-টু-১ র‍্যান্ডম চ্যাট করুন টু স্ট্রেঞ্জার্স বিডি (2 Strangers BD)-তে। ঢাকা, চট্টগ্রাম, সিলেট, রাজশাহী ও খুলনাসহ সারাদেশের রিয়েল ইউজারদের সাথে কথা বলুন।</p>
      <p lang="bn">NID বা Passport এবং ফেস ভেরিফিকেশন করলে আনলক হবে HD অডিও ও ভিডিও কল, ভয়েস মেসেজ, ২৫ এমবি ছবি ও ভিডিও শেয়ারিং, Meet n Greet, Matrimonial এবং ফিমেল ইউজারদের জন্য Chat to Earn।</p>
      <p><a href="/">এখনই চ্যাট শুরু করুন</a> · <a href="/2-strangers-bd">2 Strangers BD</a> · <a href="/bangladesh-stranger-chat">Bangladesh Stranger Chat</a></p>
    `,
  },
  {
    route: '/help',
    title: 'Help & FAQ — Two Strangers BD (2 Strangers)',
    description:
      'Frequently asked questions about Two Strangers BD (2 Strangers): how to start chatting, Only Bangladesh matching, NID/Passport verification, voice/video calls, and safety reporting.',
    h1: 'Help & FAQ — Two Strangers BD (2 Strangers)',
    body: `
      <p>Answers to common questions about Two Strangers BD (2 Strangers): anonymous chat, Only Bangladesh regional matching, NID/Passport verification tokens, WebRTC voice &amp; video calls, and reporting abusive users.</p>
      <p><a href="/">Back to Two Strangers BD</a> · <a href="/2-strangers-bd">2 Strangers BD Guide</a> · <a href="/safety">Safety Guidelines</a></p>
    `,
  },
  {
    route: '/safety',
    title: 'Safety Guidelines — Two Strangers BD (2 Strangers)',
    description:
      'Stay safe while chatting with strangers in Bangladesh on Two Strangers BD: automated PII protection, 6-strike moderation, 30-day blocking, and NID/Passport verification.',
    h1: 'Safety Guidelines — Two Strangers BD',
    body: `
      <p>Two Strangers BD protects Bangladeshi users with real-time phone number and link hiding, a 6-strike moderation engine, instant 30-day blocks, and NID/Passport verification.</p>
      <p><a href="/">Start Safe Chat</a> · <a href="/help">Help &amp; FAQ</a></p>
    `,
  },
  {
    route: '/feedback',
    title: 'Feedback — Two Strangers BD (2 Strangers)',
    description: 'Share feedback, feature requests, or bug reports with the Two Strangers BD team.',
    h1: 'Feedback — Two Strangers BD',
    body: `<p>Send suggestions or bug reports to help us improve Two Strangers BD.</p><p><a href="/">Back to Home</a></p>`,
  },
  {
    route: '/terms',
    title: 'Terms of Service — Two Strangers BD (2 Strangers)',
    description: 'Terms of Service and 18+ community rules for using Two Strangers BD (2 Strangers).',
    h1: 'Terms of Service — Two Strangers BD',
    body: `<p>Community rules and 18+ Terms of Service for Two Strangers BD.</p><p><a href="/">Back to Home</a></p>`,
  },
  {
    route: '/privacy',
    title: 'Privacy Policy — Two Strangers BD (2 Strangers)',
    description: 'Privacy Policy for Two Strangers BD: how chats, verification, and safety reports are handled.',
    h1: 'Privacy Policy — Two Strangers BD',
    body: `<p>Learn how Two Strangers BD handles anonymous chats, safety reports, and account verification.</p><p><a href="/">Back to Home</a></p>`,
  },
];

function escapeAttr(str) {
  return str.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
}

for (const item of ROUTES) {
  const fullUrl = `${SITE}${item.route}`;
  let html = baseHtml;

  html = html.replace(/<title>[\s\S]*?<\/title>/, `<title>${item.title}</title>`);
  html = html.replace(
    /<meta\s+name="description"[\s\S]*?\/>/,
    `<meta name="description" content="${escapeAttr(item.description)}" />`
  );
  html = html.replace(
    /<link\s+rel="canonical"[\s\S]*?\/>/,
    `<link rel="canonical" href="${fullUrl}" />`
  );
  html = html.replace(
    /<link\s+rel="alternate"\s+hreflang="en-BD"[\s\S]*?\/>/,
    `<link rel="alternate" hreflang="en-BD" href="${fullUrl}" />`
  );
  html = html.replace(
    /<link\s+rel="alternate"\s+hreflang="bn-BD"[\s\S]*?\/>/,
    `<link rel="alternate" hreflang="bn-BD" href="${fullUrl}" />`
  );
  html = html.replace(
    /<link\s+rel="alternate"\s+hreflang="x-default"[\s\S]*?\/>/,
    `<link rel="alternate" hreflang="x-default" href="${fullUrl}" />`
  );
  html = html.replace(
    /<meta\s+property="og:title"[\s\S]*?\/>/,
    `<meta property="og:title" content="${escapeAttr(item.title)}" />`
  );
  html = html.replace(
    /<meta\s+property="og:description"[\s\S]*?\/>/,
    `<meta property="og:description" content="${escapeAttr(item.description)}" />`
  );
  html = html.replace(
    /<meta\s+property="og:url"[\s\S]*?\/>/,
    `<meta property="og:url" content="${fullUrl}" />`
  );
  html = html.replace(
    /<meta\s+name="twitter:title"[\s\S]*?\/>/,
    `<meta name="twitter:title" content="${escapeAttr(item.title)}" />`
  );
  html = html.replace(
    /<meta\s+name="twitter:description"[\s\S]*?\/>/,
    `<meta name="twitter:description" content="${escapeAttr(item.description)}" />`
  );

  // Replace fallback root content with page-specific pre-rendered semantic HTML
  html = html.replace(
    /<div id="root">[\s\S]*?<\/div>\s*<script/,
    `<div id="root"><main style="max-width:720px;margin:0 auto;padding:48px 20px;line-height:1.65;"><h1>${item.h1}</h1>${item.body}</main></div>\n    <script`
  );

  const outDir = path.join(distDir, item.route.replace(/^\//, ''));
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'index.html'), html, 'utf8');
}

console.log(`[prerender-seo] Generated ${ROUTES.length} static SEO HTML pages in dist/client`);
