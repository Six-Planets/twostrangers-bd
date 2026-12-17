import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Coffee,
  Coins,
  Globe,
  Heart,
  ImagePlus,
  MessageCircle,
  Phone,
  ShieldCheck,
  Video,
} from 'lucide-react';
import { TopBar } from '../components/TopBar';
import { Logo } from '../components/Logo';
import { usePageSeo } from '../lib/seo';

export type SeoTopic = '2-strangers-bd' | 'bangladesh-stranger-chat' | 'bangla-random-chat';

const PAGE_DATA: Record<
  SeoTopic,
  {
    path: string;
    title: string;
    description: string;
    badge: string;
    h1: string;
    subtitle: string;
    ctaLabel: string;
    introParagraphs: string[];
    citiesHeading: string;
    citiesText: string;
    faqs: Array<{ q: string; a: string }>;
  }
> = {
  '2-strangers-bd': {
    path: '/2-strangers-bd',
    title: '2 Strangers BD (Two Strangers Bangladesh) — Free Random Chat, Voice & Video Calls',
    description:
      'Use 2 Strangers BD (Two Strangers Bangladesh) to talk to one random stranger with zero signup. Instant text chat, Only Bangladesh filter, voice notes, HD voice & video calls, 25 MB media sharing, Meet n Greet & Matrimonial.',
    badge: '2 Strangers BD · Official Guide',
    h1: '2 Strangers BD (Two Strangers Bangladesh) — Talk to One Random Stranger',
    subtitle:
      'Fast, anonymous 1-on-1 stranger chat built for Bangladesh and worldwide users. Start chatting in seconds with no registration, or verify with NID/Passport to unlock HD voice & video calls, voice notes, 25 MB image/video sharing, Meet n Greet, and Matrimonial.',
    ctaLabel: 'Start Chatting Now',
    introParagraphs: [
      'Two Strangers BD (widely searched as 2 Strangers or 2 Strangers BD) connects you instantly with one random stranger at a time. Unlike noisy group chat rooms, every conversation on Two Strangers BD is private, fast, and optimized for Bangladeshi mobile data connections.',
      'Before entering a chat, you can pick Only Bangladesh to talk exclusively with local users across Dhaka, Chattogram, Sylhet, Rajshahi, Khulna, Barishal, Rangpur, and Mymensingh — or choose Worldwide to meet people globally.',
      'For safer conversations and richer connections, users can complete quick NID or Passport + Face verification to unlock peer-to-peer WebRTC Audio Calls, Video Calls, Voice Messages, 25 MB Image & Video Sharing, Meet n Greet, Matrimonial matching, and Chat to Earn BDT rewards for Female Verified Users.',
    ],
    citiesHeading: 'Built for Bangladesh Mobile & Desktop Users',
    citiesText:
      'Whether you are on 4G mobile data in Dhaka, Chattogram, Sylhet, Cumilla, Narayanganj, Gazipur, Rajshahi, or Khulna, Two Strangers BD loads in under a second with dark and light themes, real-time typing indicators, message reactions, and instant Next matching.',
    faqs: [
      {
        q: 'Is 2 Strangers BD free to use without signup?',
        a: 'Yes. Random 1-on-1 text chat on Two Strangers BD is 100% free with zero signup, no email, and no phone number required.',
      },
      {
        q: 'How do I chat with people from Bangladesh only?',
        a: 'Tap Start chatting on the home page, select Only Bangladesh under "Who do you want to meet?", confirm you are 18+, and you will be matched directly with Bangladeshi strangers.',
      },
      {
        q: 'What features unlock after Account Verification?',
        a: 'Verifying your account with NID or Passport + Face scan unlocks HD Audio Calls, Video Calls, Voice Messages, Image & Video Sharing up to 25 MB, Meet n Greet, Matrimonial, Verification Badge, and Chat to Earn (for Female Verified Users).',
      },
      {
        q: 'How does Two Strangers BD keep chats safe?',
        a: 'Our real-time filter automatically hides phone numbers, social links, and abusive words, backed by a 6-strike moderation system, 30-day blocks, and instant reporting.',
      },
    ],
  },
  'bangladesh-stranger-chat': {
    path: '/bangladesh-stranger-chat',
    title: 'Random Stranger Chat Bangladesh — Anonymous Text, Voice & Video Chat BD',
    description:
      'Meet and chat anonymously with strangers in Bangladesh (Dhaka, Chattogram, Sylhet, Khulna, Rajshahi). Free Bangladesh stranger chat with no login, Only BD matching, voice calls, video calls & verified Meet n Greet.',
    badge: 'Bangladesh Stranger Chat · BD Only Mode',
    h1: 'Random Stranger Chat in Bangladesh — No Signup, Instant Matching',
    subtitle:
      'Looking for the smoothest anonymous stranger chat in Bangladesh? Connect 1-on-1 with real people from Dhaka, Chattogram, Sylhet, Rajshahi, Khulna, and nationwide in English or Bangla.',
    ctaLabel: 'Join Bangladesh Chat Now',
    introParagraphs: [
      'Finding a clean, spam-free random stranger chat in Bangladesh can be difficult when most platforms are full of bots or require lengthy account creation. Two Strangers BD is engineered from the ground up with zero demo bots — every match is a real person online right now.',
      'Use our Only Bangladesh filter to talk in Bangla or English about university life, cricket, music, tech, late-night thoughts, or everyday life in Bangladesh. Want to stay connected after a great chat? Mutual friends can reconnect anytime without sharing personal phone numbers.',
      'When you are ready for deeper connections, verify your identity with NID or Passport to access Meet n Greet, Matrimonial matching, encrypted peer-to-peer Voice & Video Calls, and 25 MB photo/video sharing.',
    ],
    citiesHeading: 'Active Across Every Division of Bangladesh',
    citiesText:
      'Connect instantly with Bangladeshi students, professionals, and night owls from Dhaka, Chattogram, Sylhet, Rajshahi, Khulna, Barishal, Rangpur, Mymensingh, Gazipur, and abroad (Bangladeshi diaspora worldwide).',
    faqs: [
      {
        q: 'Does Bangladesh Stranger Chat work smoothly on mobile phones?',
        a: 'Yes! Two Strangers BD is designed mobile-first for Android and iPhone browsers with lightweight bundles, instant dot-grid chat UI, and full support for Bangla and English keyboards.',
      },
      {
        q: 'Are there fake bots on Two Strangers BD?',
        a: 'No. We never use fake demo bots. Every stranger you match with is a real live user connected via WebSocket.',
      },
      {
        q: 'Can I make voice or video calls with strangers in Bangladesh?',
        a: 'Yes. Verified users can start peer-to-peer WebRTC audio calls, upgrade seamlessly to video calls, send waveform voice messages, and share images or videos up to 25 MB.',
      },
    ],
  },
  'bangla-random-chat': {
    path: '/bangla-random-chat',
    title: 'বাংলা র‍্যান্ডম স্ট্রেঞ্জার চ্যাট — টু স্ট্রেঞ্জার্স বিডি (2 Strangers BD)',
    description:
      'টু স্ট্রেঞ্জার্স বিডি (2 Strangers BD) — কোনো সাইনআপ ছাড়াই বাংলাদেশের অচেনা মানুষের সাথে ফ্রি র‍্যান্ডম চ্যাট করুন। টেক্সট চ্যাট, ভয়েস ও ভিডিও কল, ভয়েস মেসেজ, Meet n Greet, Matrimonial ও Chat to Earn।',
    badge: 'টু স্ট্রেঞ্জার্স বিডি · বাংলা চ্যাট',
    h1: 'বাংলা র‍্যান্ডম স্ট্রেঞ্জার চ্যাট — টু স্ট্রেঞ্জার্স বিডি (2 Strangers BD)',
    subtitle:
      'কোনো অ্যাকাউন্ট বা রেজিস্ট্রেশন ছাড়াই বাংলাদেশের অচেনা মানুষের সাথে ১-টু-১ কথা বলুন। নিরাপদ, দ্রুত এবং সম্পূর্ণ মোবাইল-ফ্রেন্ডলি বাংলাদেশি চ্যাট প্ল্যাটফর্ম।',
    ctaLabel: 'এখনই চ্যাট শুরু করুন',
    introParagraphs: [
      'টু স্ট্রেঞ্জার্স বিডি (Two Strangers BD / 2 Strangers BD) হলো বাংলাদেশের জন্য তৈরি আধুনিক অ্যানোনিমাস র‍্যান্ডম স্ট্রেঞ্জার চ্যাট ওয়েবসাইট। কোনো প্রোফাইল তৈরি না করেই এক ক্লিকে ঢাকা, চট্টগ্রাম, সিলেট, রাজশাহী, খুলনা, বরিশাল, রংপুর ও ময়মনসিংহসহ সারাদেশের মানুষের সাথে চ্যাট শুরু করতে পারবেন।',
      'চ্যাট শুরু করার আগেই আপনি Only Bangladesh অথবা Worldwide অপশন বেছে নিতে পারবেন। আমাদের স্মার্ট সেফটি ফিল্টার স্বয়ংক্রিয়ভাবে ফোন নম্বর, সোশ্যাল লিংক ও বাজে ভাষা ব্লক করে চ্যাটকে নিরাপদ রাখে।',
      'NID বা Passport এবং ফেস ভেরিফিকেশন সম্পন্ন করলে আনলক হবে HD অডিও ও ভিডিও কল, ভয়েস মেসেজ, ২৫ এমবি পর্যন্ত ছবি ও ভিডিও শেয়ারিং, Meet n Greet, Matrimonial এবং Female Verified ইউজারদের জন্য Chat to Earn (বিকাশ/নগদ উইথড্র)।',
    ],
    citiesHeading: 'কেন টু স্ট্রেঞ্জার্স বিডি (2 Strangers BD) সেরা?',
    citiesText:
      'দ্রুত লোডিং স্পিড, ডার্ক ও লাইট মোড, কোনো বট ছাড়া শতভাগ রিয়েল ইউজার, রিয়েল-টাইম টাইপিং ইন্ডিকেটর, ইমোজি রিঅ্যাকশন এবং সম্পূর্ণ নিরাপদ বাংলাদেশি কমিউনিটি।',
    faqs: [
      {
        q: '2 Strangers BD-তে চ্যাট করতে কি সাইনআপ বা টাকা লাগে?',
        a: 'না, র‍্যান্ডম টেক্সট চ্যাট সম্পূর্ণ ফ্রি এবং কোনো সাইনআপ বা লগইন ছাড়াই শুরু করা যায়।',
      },
      {
        q: 'শুধুমাত্র বাংলাদেশি মানুষের সাথে চ্যাট করবো কীভাবে?',
        a: 'হোম পেজ থেকে Start chatting চাপুন, এরপর Only Bangladesh সিলেক্ট করে ১৮+ কনফার্ম করলেই শুধু বাংলাদেশের ইউজারদের সাথে ম্যাচ হবে।',
      },
      {
        q: 'ভেরিফিকেশন করলে কী কী সুবিধা পাওয়া যায়?',
        a: 'ভেরিফাইড ইউজাররা অডিও কল, ভিডিও কল, ভয়েস মেসেজ, ২৫ এমবি পর্যন্ত ছবি/ভিডিও শেয়ারিং, Meet n Greet, Matrimonial এবং ফিমেল ভেরিফায়েড ইউজাররা Chat to Earn সুবিধা আনলক করতে পারেন।',
      },
    ],
  },
};

export const BangladeshSeoPage: React.FC<{ topic: SeoTopic }> = ({ topic }) => {
  const data = PAGE_DATA[topic];

  usePageSeo({
    title: data.title,
    description: data.description,
    path: data.path,
  });

  const features = [
    { icon: MessageCircle, title: 'Instant 1-on-1 Text Chat', desc: 'Zero signup, fast real-time messaging with reactions and typing status.' },
    { icon: Globe, title: 'Only Bangladesh or Worldwide', desc: 'Filter matches specifically to Bangladesh or chat globally.' },
    { icon: Phone, title: 'HD Audio & Video Calls', desc: 'Peer-to-peer WebRTC voice & video calling for verified users.' },
    { icon: ImagePlus, title: '25 MB Photo & Video Sharing', desc: 'Share images and videos up to 25 MB safely after verification.' },
    { icon: Coffee, title: 'Meet n Greet & Matrimonial', desc: 'Dedicated verified modes for meaningful friendships and serious matchmaking.' },
    { icon: Coins, title: 'Chat to Earn (bKash / Nagad)', desc: 'Exclusive BDT reward wallet for Female Verified Users.' },
  ];

  return (
    <div className="min-h-screen pt-16 pb-14 px-4">
      <TopBar />
      <main className="mx-auto max-w-3xl space-y-6">
        <section className="rounded-3xl p-6 sm:p-8 ts-card">
          <div className="flex items-center gap-3 mb-4">
            <Logo size={44} />
            <span
              className="rounded-full px-3 py-1 text-xs font-bold"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              {data.badge}
            </span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight leading-tight">
            {data.h1}
          </h1>
          <p className="mt-3 text-sm sm:text-base leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            {data.subtitle}
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link
              to="/"
              className="inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-extrabold ts-btn-primary"
            >
              {data.ctaLabel}
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              to="/safety"
              className="inline-flex items-center gap-2 rounded-full px-5 py-3 text-xs font-bold ts-surface"
            >
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              Safety Guidelines
            </Link>
          </div>
        </section>

        <section className="rounded-3xl p-6 sm:p-8 ts-card space-y-4">
          <h2 className="text-lg font-extrabold tracking-tight">
            Why People in Bangladesh Choose Two Strangers BD (2 Strangers)
          </h2>
          {data.introParagraphs.map((p, idx) => (
            <p key={idx} className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {p}
            </p>
          ))}
        </section>

        <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {features.map((f) => {
            const Icon = f.icon;
            return (
              <div key={f.title} className="rounded-2xl p-4 ts-card flex items-start gap-3">
                <div
                  className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                  style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold">{f.title}</h3>
                  <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    {f.desc}
                  </p>
                </div>
              </div>
            );
          })}
        </section>

        <section className="rounded-3xl p-6 ts-card">
          <div className="flex items-center gap-2 mb-2">
            <CheckCircle2 className="h-5 w-5 text-emerald-400" />
            <h2 className="text-base font-extrabold">{data.citiesHeading}</h2>
          </div>
          <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            {data.citiesText}
          </p>
          <div className="mt-4 flex flex-wrap gap-2 text-xs">
            <span className="inline-flex items-center gap-1 rounded-full px-3 py-1 ts-surface">
              <Video className="h-3.5 w-3.5 text-emerald-400" /> WebRTC Calls
            </span>
            <span className="inline-flex items-center gap-1 rounded-full px-3 py-1 ts-surface">
              <Heart className="h-3.5 w-3.5 text-rose-400" /> Verified Matrimonial
            </span>
            <span className="inline-flex items-center gap-1 rounded-full px-3 py-1 ts-surface">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" /> NID / Passport eKYC
            </span>
          </div>
        </section>

        <section className="rounded-3xl p-6 sm:p-8 ts-card space-y-4">
          <h2 className="text-lg font-extrabold tracking-tight">Frequently Asked Questions</h2>
          <div className="space-y-3">
            {data.faqs.map((item) => (
              <div key={item.q} className="rounded-2xl p-4 ts-surface">
                <h3 className="text-sm font-extrabold">{item.q}</h3>
                <p className="mt-1.5 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  {item.a}
                </p>
              </div>
            ))}
          </div>
        </section>

        <nav
          aria-label="Related Bangladesh Chat Guides"
          className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 pt-2 text-xs"
          style={{ color: 'var(--text-muted)' }}
        >
          <Link to="/" className="hover:underline font-bold" style={{ color: 'var(--accent)' }}>
            Start Chatting
          </Link>
          <span>·</span>
          <Link to="/2-strangers-bd" className="hover:underline">
            2 Strangers BD
          </Link>
          <span>·</span>
          <Link to="/bangladesh-stranger-chat" className="hover:underline">
            Bangladesh Stranger Chat
          </Link>
          <span>·</span>
          <Link to="/bangla-random-chat" className="hover:underline">
            বাংলা স্ট্রেঞ্জার চ্যাট
          </Link>
          <span>·</span>
          <Link to="/help" className="hover:underline">
            Help
          </Link>
          <span>·</span>
          <Link to="/safety" className="hover:underline">
            Safety
          </Link>
        </nav>
      </main>
    </div>
  );
};
