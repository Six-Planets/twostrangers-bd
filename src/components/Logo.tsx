import React, { useState } from 'react';

export const Logo: React.FC<{ size?: number; hero?: boolean }> = ({ size = 40, hero = false }) => {
  const [imgFailed, setImgFailed] = useState(false);

  if (imgFailed) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-label="Two Strangers"
        className="shrink-0"
      >
        <circle cx="23" cy="32" r="15" fill="var(--accent)" />
        <circle
          cx="41"
          cy="32"
          r="15"
          fill="var(--crimson)"
          stroke="var(--bg-card)"
          strokeWidth="3.2"
        />
      </svg>
    );
  }

  return (
    <div
      className={`relative shrink-0 overflow-hidden bg-[#0B1410] ring-1 ring-white/10 ${
        hero
          ? 'rounded-2xl shadow-[0_8px_22px_rgba(24,184,126,0.24)]'
          : 'rounded-xl shadow-[0_4px_12px_rgba(24,184,126,0.18)]'
      }`}
      style={{ width: size, height: size }}
    >
      <img
        src="/logo-3d.webp"
        alt="Two Strangers"
        width={size}
        height={size}
        onError={() => setImgFailed(true)}
        className="h-full w-full object-cover scale-[1.08]"
        decoding="async"
        loading="eager"
      />
    </div>
  );
};
