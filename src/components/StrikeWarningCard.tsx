import React from 'react';

interface StrikeWarningCardProps {
  strikeCount: number;
  reason: string;
}

export const StrikeWarningCard: React.FC<StrikeWarningCardProps> = ({ strikeCount, reason }) => {
  const labels = ['Warning', 'Final warning', '1h ban', '24h ban', '7d ban', 'Ban forever'];

  return (
    <div
      className="mx-auto my-2 max-w-sm rounded-2xl p-3.5 text-xs"
      style={{
        backgroundColor: 'var(--danger-bg)',
        border: '1px solid var(--danger-border)',
      }}
    >
      <div className="flex items-center justify-between font-extrabold" style={{ color: 'var(--danger)' }}>
        <span>Strike {strikeCount} of 6</span>
        <span>{labels[Math.min(5, Math.max(0, strikeCount - 1))]}</span>
      </div>
      <p className="mt-1 leading-relaxed" style={{ color: 'var(--text-primary)' }}>
        {reason}
      </p>
      <div className="mt-2.5 grid grid-cols-6 gap-1">
        {labels.map((lbl, idx) => (
          <div key={lbl} className="text-center">
            <div
              className={`h-1.5 rounded-full ${
                idx < strikeCount ? 'bg-red-500' : 'bg-white/15'
              }`}
            />
            <span className="mt-1 block text-[9px]" style={{ color: 'var(--text-muted)' }}>
              {idx + 1}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};
