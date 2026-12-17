import React from 'react';
import { ShieldAlert, ShieldCheck, X } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const NeedVerificationModal: React.FC = () => {
  const { needVerificationOpen, setNeedVerificationOpen, setFaceModalOpen } = useApp();

  if (!needVerificationOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4"
      onClick={() => setNeedVerificationOpen(false)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="need-verification-title"
        className="relative w-full max-w-sm rounded-3xl p-6 text-center ts-card"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={() => setNeedVerificationOpen(false)}
          aria-label="Close"
          className="absolute right-4 top-4 rounded-full p-1.5 hover:bg-white/10 cursor-pointer"
        >
          <X className="h-4 w-4" style={{ color: 'var(--text-muted)' }} />
        </button>

        <div
          className="mx-auto mb-3.5 flex h-12 w-12 items-center justify-center rounded-2xl"
          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
        >
          <ShieldAlert className="h-6 w-6" />
        </div>

        <h2 id="need-verification-title" className="text-lg font-extrabold tracking-tight">
          Need verification
        </h2>

        <p
          className="mt-2 text-xs leading-relaxed"
          style={{ color: 'var(--text-secondary)' }}
        >
          Account verification is necessary for the safety/security of users on 2 strangers
        </p>

        <div className="mt-5 flex flex-col gap-2">
          <button
            type="button"
            onClick={() => {
              setNeedVerificationOpen(false);
              setFaceModalOpen(true);
            }}
            className="inline-flex w-full items-center justify-center gap-2 rounded-full py-3 text-sm font-extrabold ts-btn-primary cursor-pointer"
          >
            <ShieldCheck className="h-4 w-4" />
            Verify now
          </button>
          <button
            type="button"
            onClick={() => setNeedVerificationOpen(false)}
            className="w-full rounded-full py-2.5 text-xs font-bold ts-surface transition hover:opacity-85 cursor-pointer"
          >
            Not now
          </button>
        </div>
      </div>
    </div>
  );
};
