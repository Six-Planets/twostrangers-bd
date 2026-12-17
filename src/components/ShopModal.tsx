import React, { useState } from 'react';
import { CheckCircle2, Coins, Loader2, ShoppingBag, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiUrl } from '../lib/api';

const TOKEN_PACKS = [
  { id: 'starter', name: 'Starter Pack', tokens: 50, priceBdt: 50, badge: 'Try Priority' },
  { id: 'popular', name: 'Popular Pack', tokens: 150, priceBdt: 140, badge: 'Save ৳10' },
  { id: 'vip', name: 'VIP Pack', tokens: 500, priceBdt: 450, badge: 'Save ৳50' },
];

export const ShopModal: React.FC = () => {
  const { deviceId, user, setUser, shopModalOpen, setShopModalOpen } = useApp();

  const [selectedPkg, setSelectedPkg] = useState('popular');
  const [paymentMethod, setPaymentMethod] = useState<'bkash' | 'nagad' | 'rocket'>('bkash');
  const [senderNumber, setSenderNumber] = useState('');
  const [trxId, setTrxId] = useState('');
  const [buying, setBuying] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  if (!shopModalOpen) return null;

  const tokenBalance = Number(user?.tokenBalance || 0);

  const handlePurchaseTokens = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setBuying(true);
    try {
      const res = await fetch(apiUrl('/api/tokens/purchase'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceId,
          packageId: selectedPkg,
          paymentMethod,
          senderNumber,
          trxId,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Token purchase failed');
      if (data.user) setUser(data.user);
      setSenderNumber('');
      setTrxId('');
      setFeedback({ type: 'ok', text: data.message || 'Tokens credited to your account!' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Purchase failed',
      });
    } finally {
      setBuying(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[78] flex items-center justify-center bg-black/75 p-3 sm:p-4"
      onClick={() => setShopModalOpen(false)}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-md max-h-[92dvh] overflow-y-auto rounded-3xl p-5 sm:p-6 ts-card"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-400/20 text-amber-300">
              <ShoppingBag className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold tracking-tight leading-tight">Shop</h2>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Buy Tokens for Paid Meet n Greet Priority
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShopModalOpen(false)}
            aria-label="Close Shop"
            className="rounded-full p-1.5 hover:bg-white/10 cursor-pointer"
          >
            <X className="h-5 w-5" style={{ color: 'var(--text-muted)' }} />
          </button>
        </div>

        {feedback && (
          <div
            className="mb-3 rounded-xl px-3 py-2 text-xs font-semibold"
            style={{
              backgroundColor:
                feedback.type === 'ok' ? 'var(--accent-soft)' : 'var(--danger-bg)',
              color: feedback.type === 'ok' ? 'var(--accent)' : 'var(--danger)',
              border:
                feedback.type === 'ok'
                  ? '1px solid var(--border-strong)'
                  : '1px solid var(--danger-border)',
            }}
          >
            {feedback.text}
          </div>
        )}

        <form onSubmit={handlePurchaseTokens} className="space-y-4">
          <div className="rounded-2xl p-3.5 ts-surface text-xs space-y-1.5">
            <div className="flex items-center justify-between font-extrabold">
              <span className="inline-flex items-center gap-1.5">
                <Coins className="h-4 w-4 text-amber-300" />
                Your Token Balance
              </span>
              <span className="text-amber-300">{tokenBalance} Tokens (৳{tokenBalance})</span>
            </div>
            <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              Paid Priority Rates: Text <strong>10 Tokens</strong> · Voice/Media{' '}
              <strong>5 Tokens</strong> · Voice Call <strong>15/min</strong> · Video Call{' '}
              <strong>25/min</strong>.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {TOKEN_PACKS.map((pkg) => (
              <button
                key={pkg.id}
                type="button"
                onClick={() => setSelectedPkg(pkg.id)}
                className="rounded-2xl p-3 text-center transition cursor-pointer"
                style={{
                  backgroundColor:
                    selectedPkg === pkg.id ? 'var(--accent-soft)' : 'var(--bg-surface)',
                  border:
                    selectedPkg === pkg.id
                      ? '1.5px solid var(--accent)'
                      : '1px solid var(--border-subtle)',
                }}
              >
                <div className="text-[10px] font-bold text-amber-300">{pkg.badge}</div>
                <div className="mt-1 text-base font-extrabold">{pkg.tokens}</div>
                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  Tokens
                </div>
                <div className="mt-1.5 text-xs font-extrabold text-emerald-400">
                  ৳{pkg.priceBdt}
                </div>
              </button>
            ))}
          </div>

          <div>
            <label
              className="mb-1.5 block text-[11px] font-bold"
              style={{ color: 'var(--text-secondary)' }}
            >
              Pay via bKash / Nagad / Rocket (Send Money to 01700-000000)
            </label>
            <div className="grid grid-cols-3 gap-2 mb-2.5">
              {(['bkash', 'nagad', 'rocket'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setPaymentMethod(m)}
                  className={`rounded-xl py-2 text-xs font-extrabold uppercase cursor-pointer ${
                    paymentMethod === m ? 'ts-btn-primary' : 'ts-surface'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
            <div className="space-y-2">
              <input
                type="tel"
                value={senderNumber}
                onChange={(e) => setSenderNumber(e.target.value)}
                placeholder="Your sender number (01XXXXXXXXX)"
                className="w-full rounded-xl px-3.5 py-2.5 text-sm outline-none ts-surface"
              />
              <input
                type="text"
                value={trxId}
                onChange={(e) => setTrxId(e.target.value)}
                placeholder="Payment TrxID (e.g. BKA9X21K8)"
                className="w-full rounded-xl px-3.5 py-2.5 text-sm outline-none ts-surface"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={buying}
            className="w-full inline-flex items-center justify-center gap-2 rounded-full py-3 text-sm font-extrabold ts-btn-primary cursor-pointer disabled:opacity-60"
          >
            {buying ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <CheckCircle2 className="h-4 w-4" />
            )}
            {buying ? 'Crediting Tokens...' : 'Buy & Credit Tokens'}
          </button>
        </form>
      </div>
    </div>
  );
};
