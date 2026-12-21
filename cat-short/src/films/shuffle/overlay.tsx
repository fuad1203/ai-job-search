// The titles over the game: a serif with one gold italic word (Instrument Serif), rounded-sans helper lines (Nunito),
// a tracked-caps subtitle between two rules. Sizes and places from the teardown (title y 12%, question y 76%).
import React from 'react';
import { G } from './film';

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const ramp = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
const easeOut = (x: number) => 1 - Math.pow(1 - x, 3);
const GOLD = '#e9c27a';
const SHADOW = '0 4px 18px rgba(0,0,0,0.55), 0 2px 4px rgba(0,0,0,0.4)';

const serif: React.CSSProperties = { fontFamily: 'ISerif', fontWeight: 400, color: '#fbf6ee', textShadow: SHADOW, lineHeight: 1, whiteSpace: 'nowrap' };
const gold: React.CSSProperties = { fontStyle: 'italic', color: GOLD };
const sans: React.CSSProperties = { fontFamily: 'Nunito', fontWeight: 700, color: '#f1e9dc', textShadow: SHADOW, whiteSpace: 'nowrap' };

/** a block that pops in (scale 0.9 -> 1 over 6 frames, fading up) and fades out */
function Pop({ t, a, b, y, children }: { t: number; a: number; b: number; y: number; children: React.ReactNode }) {
  const k = easeOut(ramp(t, a, a + 0.2));
  const out = 1 - ramp(t, b - 0.15, b);
  const o = Math.min(k, out);
  if (o <= 0) return null;
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: `${y * 100}%`, display: 'flex', flexDirection: 'column', alignItems: 'center', transform: `translateY(-50%) scale(${0.9 + 0.1 * k})`, opacity: o }}>
      {children}
    </div>
  );
}

export const Overlay: React.FC<{ t: number }> = ({ t }) => {
  const n = G.answer + 1;
  // the title is on from the first frame, goes for the question, and is back for the last frame (the loop)
  const titleO = Math.max(1 - ramp(t, G.stop - 0.25, G.stop), ramp(t, G.reset[1] - 0.2, G.reset[1] + 0.2));
  return (
    <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
      {titleO > 0 ? (
        <div style={{ position: 'absolute', left: 0, right: 0, top: '11.5%', transform: 'translateY(-50%)', display: 'flex', flexDirection: 'column', alignItems: 'center', opacity: titleO }}>
          <div style={{ ...serif, fontSize: 112 }}>
            <span style={gold}>{G.title}</span> level.
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 22, marginTop: 20 }}>
            <div style={{ width: 70, height: 2, background: 'rgba(241,233,220,0.6)' }} />
            <div style={{ ...sans, fontSize: 30, letterSpacing: '0.38em', marginRight: '-0.38em' }}>
              FOLLOW THE <span style={{ color: GOLD }}>QUEEN</span>
            </div>
            <div style={{ width: 70, height: 2, background: 'rgba(241,233,220,0.6)' }} />
          </div>
        </div>
      ) : null}
      <Pop t={t} a={G.question} b={G.reveal - 0.05} y={0.775}>
        <div style={{ ...serif, fontSize: 128 }}>
          Which <span style={gold}>card?</span>
        </div>
        <div style={{ ...sans, fontSize: 46, marginTop: 22 }}>Comment the number.</div>
      </Pop>
      <Pop t={t} a={G.reveal} b={G.reset[0]} y={0.775}>
        <div style={{ ...serif, fontSize: 128 }}>
          It was <span style={gold}>Card {n}.</span>
        </div>
        <div style={{ ...sans, fontSize: 46, marginTop: 22 }}>Did you get it?</div>
      </Pop>
    </div>
  );
};
