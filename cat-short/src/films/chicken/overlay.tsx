// The hook card over the first 3 seconds: a "POV:" line at the top, the way the feed talks (white Fredoka on a black
// sticker, the emoji in colour), popping in on frame 1 with a little overshoot and a wobble, gone by 3.2 s.
import React from 'react';

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const ramp = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
const back = (x: number) => { const c = 2.2; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };

export const Overlay: React.FC<{ t: number }> = ({ t }) => {
  const k = back(ramp(t, 0, 0.22));
  const o = 1 - ramp(t, 2.95, 3.2);
  if (o <= 0) return null;
  const wob = 1.5 * Math.sin(t * 9) * (1 - ramp(t, 0, 1));
  return (
    <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
      <div style={{ position: 'absolute', left: 0, right: 0, top: '13%', display: 'flex', justifyContent: 'center', opacity: o, transform: `scale(${Math.max(0, k)}) rotate(${wob - 2}deg)` }}>
        <div style={{ background: '#111118', color: '#fff', fontFamily: 'Fredoka', fontWeight: 700, fontSize: 64, lineHeight: 1.15, padding: '18px 34px', borderRadius: 26, textAlign: 'center', boxShadow: '0 10px 30px rgba(0,0,0,0.45)' }}>
          POV: yuh jus tief di chicken <span style={{ fontFamily: 'Noto Color Emoji' }}>🍗</span>
          <div style={{ fontSize: 44, color: '#ffd23f', marginTop: 6 }}>an Mommy reach home in 5 min <span style={{ fontFamily: 'Noto Color Emoji' }}>💀</span></div>
        </div>
      </div>
    </div>
  );
};
