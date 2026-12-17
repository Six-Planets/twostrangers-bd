import React, { useEffect, useState } from 'react';
import { Coins, ArrowDownToLine, X, Wallet, CheckCircle2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiUrl } from '../lib/api';
import type { EarningsEntry } from '../types';

export const EarningsWalletModal: React.FC = () => {
  const { walletModalOpen, setWalletModalOpen, deviceId, user, setUser } = useApp();
  const [ledger, setLedger] = useState<EarningsEntry[]>([]);
  const [balance, setBalance] = useState(0);
  const [totalEarned, setTotalEarned] = useState(0);
  const [payoutMethod, setPayoutMethod] = useState<'bKash' | 'Nagad' | 'Rocket'>('bKash');
  const [payoutAccount, setPayoutAccount] = useState('');
  const [amount, setAmount] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const loadEarnings = async () => {
    try {
      const res = await fetch(apiUrl(`/api/earnings/${encodeURIComponent(deviceId)}`));
      if (!res.ok) return;
      const data = await res.json();
      setBalance(data.walletBalanceBdt || 0);
      setTotalEarned(data.totalEarnedBdt || 0);
      setLedger(data.ledger || []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (walletModalOpen) {
      setMsg(null);
      setErr(null);
      loadEarnings();
    }
  }, [walletModalOpen]);

  if (!walletModalOpen) return null;

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    try {
      const res = await fetch(apiUrl(`/api/earnings/${encodeURIComponent(deviceId)}/withdraw`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amountBdt: Number(amount),
          payoutMethod,
          payoutAccount,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Withdrawal failed');
      setBalance(data.walletBalanceBdt);
      setUser((prev) => (prev ? { ...prev, walletBalanceBdt: data.walletBalanceBdt } : prev));
      setMsg(`Withdrawal request submitted via ${payoutMethod}!`);
      setAmount('');
      loadEarnings();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Withdrawal failed');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      onClick={() => setWalletModalOpen(false)}
    >
      <div
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl p-6 ts-card"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-400/20 text-amber-300">
              <Wallet className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold">Chat to Earn Wallet</h2>
              <p className="text-xs text-amber-300/90 font-semibold">
                Female Verified User Exclusive Perk
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setWalletModalOpen(false)}
            className="rounded-full p-1.5 hover:bg-white/10 cursor-pointer"
          >
            <X className="h-5 w-5" style={{ color: 'var(--text-muted)' }} />
          </button>
        </div>

        {/* Balance Card */}
        <div className="mb-4 grid grid-cols-2 gap-3">
          <div className="rounded-2xl p-4 ts-surface">
            <div className="text-[11px] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              Available Balance
            </div>
            <div className="mt-1 text-2xl font-extrabold text-emerald-400">
              ৳{balance.toFixed(2)}
            </div>
          </div>
          <div className="rounded-2xl p-4 ts-surface">
            <div className="text-[11px] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              Lifetime Earned
            </div>
            <div className="mt-1 text-2xl font-extrabold">৳{totalEarned.toFixed(2)}</div>
          </div>
        </div>

        {/* Earning Rates */}
        <div className="mb-4 rounded-2xl p-3.5 ts-surface text-xs">
          <div className="mb-2 flex items-center gap-1.5 font-bold">
            <Coins className="h-3.5 w-3.5 text-amber-300" />
            Live Earning Rates
          </div>
          <div className="grid grid-cols-2 gap-y-1.5 gap-x-3" style={{ color: 'var(--text-secondary)' }}>
            <div>Chat message: <strong className="text-emerald-400">৳0.75</strong></div>
            <div>Voice message: <strong className="text-emerald-400">৳3.00</strong></div>
            <div>Voice call: <strong className="text-emerald-400">৳5.00/min</strong></div>
            <div>Video call: <strong className="text-emerald-400">৳10.00/min</strong></div>
          </div>
        </div>

        {/* Withdrawal Form */}
        {user?.isVerified && user?.verifiedGender === 'female' && (
          <form onSubmit={handleWithdraw} className="mb-5 rounded-2xl p-4 ts-surface space-y-3">
            <div className="text-xs font-bold flex items-center gap-1.5">
              <ArrowDownToLine className="h-3.5 w-3.5 text-emerald-400" />
              Withdraw Earnings (Min ৳10)
            </div>
            <div className="flex gap-2">
              {(['bKash', 'Nagad', 'Rocket'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setPayoutMethod(m)}
                  className={`flex-1 rounded-xl py-1.5 text-xs font-bold border cursor-pointer ${
                    payoutMethod === m
                      ? 'border-emerald-400 bg-emerald-500/15 text-emerald-300'
                      : 'border-white/10'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                placeholder={`${payoutMethod} Number (01XXXXXXXXX)`}
                value={payoutAccount}
                onChange={(e) => setPayoutAccount(e.target.value)}
                className="rounded-xl border px-3 py-2 text-xs outline-none"
                style={{
                  backgroundColor: 'var(--bg-card)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              />
              <input
                type="number"
                step="0.01"
                placeholder="Amount (BDT)"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="rounded-xl border px-3 py-2 text-xs outline-none"
                style={{
                  backgroundColor: 'var(--bg-card)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>
            {msg && (
              <div className="flex items-center gap-1.5 text-xs text-emerald-400 font-semibold">
                <CheckCircle2 className="h-3.5 w-3.5" /> {msg}
              </div>
            )}
            {err && <div className="text-xs text-red-400 font-medium">{err}</div>}
            <button
              type="submit"
              className="w-full rounded-xl py-2.5 text-xs font-extrabold ts-btn-primary cursor-pointer"
            >
              Request Instant Payout
            </button>
          </form>
        )}

        {/* Ledger */}
        <div className="text-xs font-bold mb-2" style={{ color: 'var(--text-muted)' }}>
          Recent Activity
        </div>
        <div className="max-h-48 space-y-2 overflow-y-auto pr-1">
          {ledger.length === 0 ? (
            <div className="rounded-2xl p-4 text-center text-xs ts-surface" style={{ color: 'var(--text-muted)' }}>
              Start chatting, sending voice notes, or taking calls to earn rewards!
            </div>
          ) : (
            ledger.map((item) => (
              <div key={item.id} className="flex items-center justify-between rounded-xl px-3 py-2.5 ts-surface text-xs">
                <div>
                  <div className="font-semibold">{item.description}</div>
                  <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    {new Date(item.created_at).toLocaleString()} · {item.status}
                  </div>
                </div>
                <span
                  className={`font-extrabold ${
                    item.amount_bdt >= 0 ? 'text-emerald-400' : 'text-amber-300'
                  }`}
                >
                  {item.amount_bdt >= 0 ? `+৳${item.amount_bdt.toFixed(2)}` : `-৳${Math.abs(item.amount_bdt).toFixed(2)}`}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
