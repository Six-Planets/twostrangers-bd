import React from 'react';
import { Megaphone, AlertTriangle, Siren } from 'lucide-react';

interface ReportModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (reason: string) => void;
}

export const ReportModal: React.FC<ReportModalProps> = ({ open, onClose, onSubmit }) => {
  if (!open) return null;

  const reasons = [
    {
      id: 'Spam or scam',
      icon: Megaphone,
      color: '#F44E63',
      desc: 'Ads, selling, links, bots',
    },
    {
      id: 'Abuse or harassment',
      icon: AlertTriangle,
      color: '#F59E0B',
      desc: 'Threats, insults, sexual or hateful messages',
    },
    {
      id: 'Underage or unsafe',
      icon: Siren,
      color: '#EF4444',
      desc: 'Seems under 18, or someone may be in danger',
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div className="w-full max-w-md rounded-3xl p-6 ts-card" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-extrabold tracking-tight">Report and next</h2>
        <p className="mt-1.5 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          Pick a reason. The chat ends, the recent messages are sent to us for review, and we find
          you someone new.
        </p>
        <p className="mt-1.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
          A person checks every report. False or revenge reports can lead to a warning or a ban.
        </p>

        <div className="mt-4 space-y-2.5">
          {reasons.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSubmit(item.id)}
                className="flex w-full items-center gap-3.5 rounded-2xl p-3.5 text-left ts-surface transition hover:border-red-400/50 cursor-pointer"
              >
                <div
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                  style={{ backgroundColor: `${item.color}1E`, color: item.color }}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-sm font-bold">{item.id}</div>
                  <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                    {item.desc}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-4 w-full rounded-2xl py-2.5 text-xs font-bold ts-surface cursor-pointer"
        >
          Cancel
        </button>
      </div>
    </div>
  );
};
