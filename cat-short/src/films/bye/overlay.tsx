// The fireball: a ring of flame bursts out of the centre (a hole in the middle, his face through it), fills the frame
// for a beat to hide the cut, and burns off. Flames are radial gradients pushed around by an SVG turbulence filter.
import React from 'react';
import { W } from './film';

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const ramp = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));

export const Overlay: React.FC<{ t: number }> = ({ t }) => {
  const a = W.fire, c = W.cut;
  if (t < a || t > c + 0.6) return null;
  const grow = ramp(t, a, c - 0.05); // the ring's radius, 0..1
  const hole = Math.max(0, 1 - ramp(t, a + 0.12, c)) * 0.55; // the hole closes as the ring grows
  const out = 1 - ramp(t, c + 0.05, c + 0.6); // burns off after the cut
  const R = 15 + 140 * Math.pow(grow, 0.7);
  const seed = Math.floor(t * 30);
  const g = `radial-gradient(circle at 50% 46%, rgba(255,170,40,0) ${R * hole}%, rgba(255,250,210,1) ${R * hole + 4}%, rgba(255,190,50,1) ${R * 0.55}%, rgba(255,110,10,0.95) ${R * 0.8}%, rgba(200,40,0,0) ${R}%)`;
  return (
    <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', opacity: out }}>
      <svg width="0" height="0" style={{ position: 'absolute' }}>
        <filter id="flame">
          <feTurbulence type="fractalNoise" baseFrequency="0.012 0.03" numOctaves="3" seed={seed} result="n" />
          <feDisplacementMap in="SourceGraphic" in2="n" scale="140" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </svg>
      <div style={{ position: 'absolute', inset: '-10%', background: g, filter: 'url(#flame)', mixBlendMode: 'screen' }} />
      <div style={{ position: 'absolute', inset: '-10%', background: g, filter: 'url(#flame) blur(6px)', opacity: 0.8, mixBlendMode: 'screen', transform: 'rotate(40deg) scale(0.92)' }} />
    </div>
  );
};
