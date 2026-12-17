import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Database, ShieldCheck, Coins, Flag, MessageSquare } from 'lucide-react';
import { TopBar } from '../components/TopBar';
import { apiUrl } from '../lib/api';
import { usePageSeo } from '../lib/seo';

interface OverviewData {
  counts: {
    users: number;
    verifiedUsers: number;
    verifiedFemale: number;
    verifiedMale: number;
    sessions: number;
    messages: number;
    voiceMessages: number;
    calls: number;
    reports: number;
    totalPayoutsBdt: number;
    platformProfitBdt?: number;
    grossTokenSalesBdt?: number;
    matrimonialProfiles?: number;
  };
  sessions: Array<{
    id: string;
    mode: string;
    region: string;
    user_a_id: string;
    user_b_id: string;
    started_at: string;
    total_messages: number;
    total_calls: number;
  }>;
  verifications: Array<{
    id: string;
    user_id: string;
    status: string;
    detected_gender: string;
    gender_confidence: number;
    estimated_age: number;
    doc_type?: string | null;
    doc_number?: string | null;
    phone_number?: string | null;
    verification_token?: string | null;
    token_used?: number;
    method: string;
    created_at: string;
  }>;
  reports: Array<{
    id: string;
    session_id: string;
    reporter_id: string;
    reported_id: string;
    reason: string;
    status: string;
    created_at: string;
  }>;
  moderation: Array<{
    user_id: string;
    strike_count: number;
    ban_id?: string;
    ban_reason?: string;
    banned_until?: string;
    appeal_status?: string;
    appeal_text?: string;
  }>;
  earnings: Array<{
    id: string;
    user_id: string;
    type: string;
    amount_bdt: number;
    description: string;
    status: string;
    created_at: string;
  }>;
  platformRevenue?: Array<{
    id: string;
    source_type: string;
    payer_user_id: string;
    earner_user_id: string;
    gross_bdt: number;
    earner_share_bdt: number;
    platform_profit_bdt: number;
    description: string;
    created_at: string;
  }>;
  tokenPurchases?: Array<{
    id: string;
    user_id: string;
    package_id: string;
    tokens: number;
    price_bdt: number;
    payment_method: string;
    sender_number: string;
    trx_id: string;
    status: string;
    created_at: string;
  }>;
  matrimonialProfiles?: Array<{
    user_id: string;
    full_name: string;
    gender: string;
    age: number;
    division: string;
    education: string;
    profession: string;
  }>;
  feedback: Array<{
    id: string;
    category: string;
    choice: string;
    comment?: string;
    created_at: string;
  }>;
  helpTickets: Array<{
    id: string;
    type: string;
    topic?: string;
    message: string;
    email?: string;
    created_at: string;
  }>;
}

export const AdminPage: React.FC = () => {
  const [data, setData] = useState<OverviewData | null>(null);
  const [tab, setTab] = useState<'sessions' | 'verifications' | 'earnings' | 'profit' | 'matrimonial' | 'moderation'>('sessions');
  const [transcript, setTranscript] = useState<Array<{ id: string; sender_id: string; type: string; filtered_content: string; created_at: string }>>([]);

  const load = async () => {
    const res = await fetch(apiUrl('/api/admin/overview'));
    if (res.ok) setData(await res.json());
  };

  usePageSeo({
    title: 'Admin Explorer — Two Strangers BD',
    description: 'Database and moderation dashboard for Two Strangers BD.',
    path: '/admin',
  });

  useEffect(() => {
    load();
  }, []);

  const viewSession = async (id: string) => {
    const res = await fetch(apiUrl(`/api/history/session/${encodeURIComponent(id)}`));
    if (res.ok) {
      const json = await res.json();
      setTranscript(json.messages || []);
    }
  };

  const unbanUser = async (userId: string) => {
    await fetch(apiUrl('/api/admin/unban'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId }),
    });
    load();
  };

  return (
    <div className="min-h-screen pt-16 pb-10 px-4">
      <TopBar />
      <div className="mx-auto max-w-6xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link to="/" className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold ts-card">
              <ArrowLeft className="h-4 w-4" /> Home
            </Link>
            <div>
              <h1 className="text-xl font-extrabold flex items-center gap-2">
                <Database className="h-5 w-5 text-emerald-400" />
                Database &amp; Moderation Admin
              </h1>
              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                Inspect saved chat history, face verifications, Chat-to-Earn ledger &amp; moderation
              </p>
            </div>
          </div>
        </div>

        {data && (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
              {[
                { label: 'Users', val: data.counts.users },
                { label: 'Verified (F/M)', val: `${data.counts.verifiedFemale}F / ${data.counts.verifiedMale}M` },
                { label: 'Token Sales', val: `৳${Number(data.counts.grossTokenSalesBdt || 0).toFixed(2)}` },
                { label: 'App Profit (30%)', val: `৳${Number(data.counts.platformProfitBdt || 0).toFixed(2)}` },
                { label: 'Female Earned (70%)', val: `৳${Number(data.counts.totalPayoutsBdt).toFixed(2)}` },
                { label: 'Matrimonial CVs', val: data.counts.matrimonialProfiles || 0 },
              ].map((s) => (
                <div key={s.label} className="rounded-2xl p-4 ts-card">
                  <div className="text-[11px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>
                    {s.label}
                  </div>
                  <div className="mt-1 text-lg font-extrabold">{s.val}</div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap gap-2">
              {[
                { id: 'sessions', label: 'Saved Chats', icon: MessageSquare },
                { id: 'verifications', label: 'Verifications', icon: ShieldCheck },
                { id: 'profit', label: 'App Profit (30%) & Tokens', icon: Coins },
                { id: 'earnings', label: 'Female Payouts (70%)', icon: Coins },
                { id: 'matrimonial', label: 'Matrimonial CVs', icon: ShieldCheck },
                { id: 'moderation', label: 'Reports & Bans', icon: Flag },
              ].map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTab(t.id as typeof tab)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold cursor-pointer ${
                      tab === t.id ? 'ts-btn-primary' : 'ts-card'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {t.label}
                  </button>
                );
              })}
            </div>

            {tab === 'sessions' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-3xl p-4 ts-card space-y-2 max-h-[60vh] overflow-y-auto">
                  {data.sessions.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => viewSession(s.id)}
                      className="w-full rounded-2xl p-3 text-left ts-surface hover:border-emerald-400/50 cursor-pointer"
                    >
                      <div className="flex justify-between text-xs font-bold">
                        <span className="capitalize">{s.mode} · {s.region}</span>
                        <span>{s.total_messages} msgs · {s.total_calls} calls</span>
                      </div>
                      <div className="mt-1 text-[10px] font-mono" style={{ color: 'var(--text-muted)' }}>
                        {s.user_a_id.slice(0, 14)} ↔ {s.user_b_id.slice(0, 14)}
                      </div>
                    </button>
                  ))}
                </div>
                <div className="rounded-3xl p-4 ts-card max-h-[60vh] overflow-y-auto space-y-2">
                  <div className="text-xs font-bold" style={{ color: 'var(--text-muted)' }}>
                    Saved Messages Preview
                  </div>
                  {transcript.map((m) => (
                    <div key={m.id} className="rounded-xl p-2.5 ts-surface text-xs">
                      <span className="font-mono text-[10px] text-emerald-400">{m.sender_id.slice(0, 10)}: </span>
                      <span>{m.filtered_content}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tab === 'verifications' && (
              <div className="rounded-3xl p-4 ts-card space-y-2">
                {data.verifications.map((v) => (
                  <div key={v.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl p-3 ts-surface text-xs">
                    <div className="space-y-1">
                      <div>
                        <span className="font-mono font-bold">{v.user_id.slice(0, 18)}</span>
                        <span className="ml-2 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300 uppercase">
                          {v.detected_gender} ({Math.round((v.gender_confidence || 0) * 100)}%)
                        </span>
                        <span className="ml-2">Est. Age {v.estimated_age}</span>
                        {v.doc_type && (
                          <span className="ml-2 rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-bold uppercase">
                            {v.doc_type}: {v.doc_number || '—'}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                        Phone: <span className="font-mono">{v.phone_number || '—'}</span> · Token:{' '}
                        <span className="font-mono font-bold text-amber-300">
                          {v.verification_token || '—'}
                        </span>{' '}
                        · Status:{' '}
                        <span className="font-bold uppercase">{v.status || 'verified'}</span>
                      </div>
                    </div>
                    <div style={{ color: 'var(--text-muted)' }}>
                      {v.method} · {new Date(v.created_at).toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {tab === 'profit' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-3xl p-4 ts-card space-y-2">
                  <div className="text-xs font-extrabold text-emerald-400">
                    App Owner Profit Ledger (30% Commission)
                  </div>
                  {(data.platformRevenue || []).length === 0 ? (
                    <div className="text-xs py-6 text-center" style={{ color: 'var(--text-muted)' }}>
                      No paid Meet n Greet sessions recorded yet.
                    </div>
                  ) : (
                    (data.platformRevenue || []).map((r) => (
                      <div key={r.id} className="flex items-center justify-between rounded-2xl p-3 ts-surface text-xs">
                        <div>
                          <div className="font-bold">{r.description}</div>
                          <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                            Gross: ৳{r.gross_bdt.toFixed(2)} · Female 70%: ৳{r.earner_share_bdt.toFixed(2)}
                          </div>
                        </div>
                        <div className="font-extrabold text-emerald-400">
                          +৳{r.platform_profit_bdt.toFixed(2)}
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <div className="rounded-3xl p-4 ts-card space-y-2">
                  <div className="text-xs font-extrabold text-amber-300">
                    Token Store Purchases (bKash / Nagad / Rocket)
                  </div>
                  {(data.tokenPurchases || []).length === 0 ? (
                    <div className="text-xs py-6 text-center" style={{ color: 'var(--text-muted)' }}>
                      No token purchases yet.
                    </div>
                  ) : (
                    (data.tokenPurchases || []).map((p) => (
                      <div key={p.id} className="flex items-center justify-between rounded-2xl p-3 ts-surface text-xs">
                        <div>
                          <div className="font-bold uppercase">
                            {p.payment_method} · TrxID: {p.trx_id}
                          </div>
                          <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                            {p.sender_number} · {p.tokens} Tokens
                          </div>
                        </div>
                        <div className="font-extrabold text-amber-300">৳{p.price_bdt}</div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {tab === 'matrimonial' && (
              <div className="rounded-3xl p-4 ts-card space-y-2">
                {(data.matrimonialProfiles || []).length === 0 ? (
                  <div className="text-xs py-6 text-center" style={{ color: 'var(--text-muted)' }}>
                    No Matrimonial CVs created yet.
                  </div>
                ) : (
                  (data.matrimonialProfiles || []).map((cv) => (
                    <div key={cv.user_id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl p-3 ts-surface text-xs">
                      <div>
                        <span className="font-extrabold">{cv.full_name}</span>
                        <span className="ml-2 uppercase rounded-full bg-rose-500/20 px-2 py-0.5 text-[10px] font-bold text-rose-300">
                          {cv.gender} · {cv.age}y
                        </span>
                        <span className="ml-2" style={{ color: 'var(--text-secondary)' }}>
                          {cv.education} · {cv.profession} · {cv.division}
                        </span>
                      </div>
                      <span className="font-mono text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        {cv.user_id.slice(0, 14)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            )}

            {tab === 'earnings' && (
              <div className="rounded-3xl p-4 ts-card space-y-2">
                {data.earnings.map((e) => (
                  <div key={e.id} className="flex items-center justify-between rounded-2xl p-3 ts-surface text-xs">
                    <div>
                      <div className="font-bold">{e.description}</div>
                      <div className="text-[10px] font-mono" style={{ color: 'var(--text-muted)' }}>
                        {e.user_id.slice(0, 18)} · {e.type} · {e.status}
                      </div>
                    </div>
                    <div className={`font-extrabold ${e.amount_bdt >= 0 ? 'text-emerald-400' : 'text-amber-300'}`}>
                      {e.amount_bdt >= 0 ? `+৳${e.amount_bdt.toFixed(2)}` : `-৳${Math.abs(e.amount_bdt).toFixed(2)}`}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {tab === 'moderation' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-3xl p-4 ts-card space-y-2">
                  <div className="text-xs font-bold" style={{ color: 'var(--text-muted)' }}>Reports ({data.reports.length})</div>
                  {data.reports.map((r) => (
                    <div key={r.id} className="rounded-2xl p-3 ts-surface text-xs">
                      <div className="font-bold text-red-400">{r.reason}</div>
                      <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        {new Date(r.created_at).toLocaleString()} · {r.status}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="rounded-3xl p-4 ts-card space-y-2">
                  <div className="text-xs font-bold" style={{ color: 'var(--text-muted)' }}>Strikes &amp; Bans</div>
                  {data.moderation.map((m) => (
                    <div key={m.user_id} className="flex items-center justify-between rounded-2xl p-3 ts-surface text-xs">
                      <div>
                        <div className="font-mono font-bold">{m.user_id.slice(0, 16)}</div>
                        <div style={{ color: 'var(--text-secondary)' }}>
                          Strikes: {m.strike_count}/6 {m.ban_reason ? `· ${m.ban_reason}` : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => unbanUser(m.user_id)}
                        className="rounded-xl px-3 py-1 text-xs font-bold ts-btn-primary cursor-pointer"
                      >
                        Reset/Unban
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
