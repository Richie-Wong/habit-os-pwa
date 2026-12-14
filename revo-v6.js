/* =========================================================
 * R.EVO v6.0.3 — ON-DEMAND 60FPS CANVAS FX ENGINE (0% IDLE CPU)
 * Homing Energy Orbs, Shockwaves & Rank-Up Supernova Particles
 * ========================================================= */

const RevoFxV6 = (() => {
  let particles = [];
  let rings = [];
  let rafId = null;

  function getCanvas() {
    let c = document.getElementById('revoFxV6Canvas');
    if (!c) {
      c = document.createElement('canvas');
      c.id = 'revoFxV6Canvas';
      c.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:990;';
      document.body.appendChild(c);
    }
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
      c.style.width = w + 'px';
      c.style.height = h + 'px';
    }
    const ctx = c.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { c, ctx, w, h };
  }

  function tick() {
    const env = getCanvas();
    if (!env) { rafId = null; return; }
    const { ctx, w, h } = env;
    ctx.clearRect(0, 0, w, h);

    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i];
      r.radius += (r.maxRadius - r.radius) * 0.14;
      r.alpha -= 0.032;
      if (r.alpha <= 0.01) { rings.splice(i, 1); continue; }
      ctx.save();
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
      ctx.strokeStyle = r.color.replace('ALPHA', r.alpha.toFixed(3));
      ctx.lineWidth = r.lineWidth;
      ctx.stroke();
      ctx.restore();
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      if (p.homing) {
        p.vx += (p.tx - p.x) * 0.025;
        p.vy += (p.ty - p.y) * 0.025;
        p.vx *= 0.88;
        p.vy *= 0.88;
        p.x += p.vx;
        p.y += p.vy;
        const dist = Math.hypot(p.tx - p.x, p.ty - p.y);
        p.life -= dist < 24 ? 0.14 : 0.018;
      } else {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += p.gravity;
        p.vx *= 0.985;
        p.life -= p.decay;
      }
      if (p.life <= 0.02) { particles.splice(i, 1); continue; }

      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
      ctx.fillStyle = p.color;
      ctx.shadowColor = p.color;
      ctx.shadowBlur = p.glow || 10;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (particles.length > 0 || rings.length > 0) {
      rafId = requestAnimationFrame(tick);
    } else {
      ctx.clearRect(0, 0, w, h);
      rafId = null;
    }
  }

  function wake() {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (!rafId) rafId = requestAnimationFrame(tick);
  }

  function fireOrbs(originEl) {
    const rect = originEl ? originEl.getBoundingClientRect() : null;
    const sx = rect ? rect.left + rect.width / 2 : window.innerWidth * 0.78;
    const sy = rect ? rect.top + rect.height / 2 : window.innerHeight * 0.5;
    const tx = window.innerWidth * 0.5;
    const ty = 58;
    for (let i = 0; i < 16; i++) {
      const ang = (Math.PI * 2 * i) / 16 + Math.random() * 0.4;
      const spd = 2.5 + Math.random() * 4.5;
      particles.push({
        homing: true,
        x: sx, y: sy, tx, ty,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 2,
        size: 2.2 + Math.random() * 2.4,
        color: i % 3 === 0 ? '#f5c451' : '#38bdf8',
        glow: 12,
        life: 1
      });
    }
    rings.push({ x: sx, y: sy, radius: 6, maxRadius: 54, lineWidth: 2, alpha: 0.75, color: 'rgba(245, 196, 81, ALPHA)' });
    wake();
  }

  function fireShockwave(isRank) {
    const cx = window.innerWidth * 0.5;
    const cy = window.innerHeight * 0.45;
    const count = isRank ? 78 : 42;
    rings.push({ x: cx, y: cy, radius: 14, maxRadius: isRank ? 260 : 170, lineWidth: isRank ? 3.5 : 2.5, alpha: 0.9, color: 'rgba(56, 189, 248, ALPHA)' });
    rings.push({ x: cx, y: cy, radius: 8, maxRadius: isRank ? 210 : 125, lineWidth: 2, alpha: 0.85, color: 'rgba(245, 196, 81, ALPHA)' });
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = (isRank ? 3 : 2) + Math.random() * (isRank ? 8.5 : 5.5);
      particles.push({
        homing: false,
        x: cx, y: cy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 1.5,
        gravity: 0.09,
        size: 1.8 + Math.random() * 2.8,
        color: i % 2 === 0 ? '#f5c451' : '#7dd3fc',
        glow: 14,
        life: 1,
        decay: 0.016 + Math.random() * 0.015
      });
    }
    wake();
  }

  return { fireOrbs, fireShockwave };
})();

document.addEventListener('DOMContentLoaded', () => {
  if (typeof window.revoGoal === 'function') {
    const origGoal = window.revoGoal;
    window.revoGoal = function (inputId, targetVal, rowId) {
      const r = origGoal.apply(this, arguments);
      const row = document.getElementById(rowId);
      const btn = row ? row.querySelector('.revo-goal-btn') : null;
      RevoFxV6.fireOrbs(btn || row);
      return r;
    };
  }
  if (typeof window.revoShowInjectResult === 'function') {
    const origInject = window.revoShowInjectResult;
    window.revoShowInjectResult = function () {
      RevoFxV6.fireShockwave(false);
      return origInject.apply(this, arguments);
    };
  }
  if (typeof window.revoShowRankUp === 'function') {
    const origRank = window.revoShowRankUp;
    window.revoShowRankUp = function () {
      RevoFxV6.fireShockwave(true);
      return origRank.apply(this, arguments);
    };
  }
  if (typeof window.revoShowEvolution === 'function') {
    const origEvo = window.revoShowEvolution;
    window.revoShowEvolution = function () {
      RevoFxV6.fireShockwave(true);
      return origEvo.apply(this, arguments);
    };
  }
});
