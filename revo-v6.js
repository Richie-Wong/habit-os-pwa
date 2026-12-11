/* =========================================================
 * R.EVO v6.0 — SOLO MONARCH VISUAL & 60FPS FX ENGINE
 * - Hybrid 2.5D Monarch Character Stage (MP4 Loop / Static Portrait / SVG Fallback)
 * - Gym XP / SMM Physique Tier Scaling & Live Title Aura Layers
 * - 5-Tier Armory Artwork Progression (T1 → T5)
 * - On-Demand 60fps Canvas Energy Orbs, Shockwaves & Rank-Up Embers (0% Idle CPU)
 * ========================================================= */

const REVO_V6_ROLE_ASSETS = {
  ceo: { mp4: './assets/role-ceo.mp4', img: './assets/role-ceo.jpg', title: 'ENTREPRENEUR · 藍金統御者' },
  holistic: { mp4: './assets/role-ceo.mp4', img: './assets/role-ceo.jpg', title: 'HOLISTIC · 藍金統御者' },
  overall: { mp4: './assets/role-ceo.mp4', img: './assets/role-ceo.jpg', title: 'ENTREPRENEUR · 藍金統御者' },
  intellect: { mp4: './assets/role-engineer.mp4', img: './assets/role-engineer.jpg', title: 'ENGINEER · 全息構築師' },
  engineer: { mp4: './assets/role-engineer.mp4', img: './assets/role-engineer.jpg', title: 'ENGINEER · 全息構築師' },
  spiritual: { mp4: './assets/role-teacher.mp4', img: './assets/role-teacher.jpg', title: 'TEACHER · 星流導師' },
  teacher: { mp4: './assets/role-teacher.mp4', img: './assets/role-teacher.jpg', title: 'TEACHER · 星流導師' },
  body: { mp4: './assets/role-hunter.mp4', img: './assets/role-hunter.jpg', title: 'HUNTER · 鍛鋼獵手' },
  hunter: { mp4: './assets/role-hunter.mp4', img: './assets/role-hunter.jpg', title: 'HUNTER · 鍛鋼獵手' }
};

const REVO_V6_WEAPON_ART = {
  barbell: './assets/wp-barbell.jpg',
  hourglass: './assets/wp-hourglass.jpg',
  forge: './assets/wp-forge.jpg',
  conduit: './assets/wp-conduit.jpg',
  codex: './assets/wp-codex.jpg'
};

/* ===== On-Demand 60fps Canvas Particle & Shockwave Engine ===== */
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

    // Update & draw expanding shockwave rings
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

    // Update & draw particles / homing energy orbs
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

/* ===== Hybrid 2.5D Monarch Hero Stage Enhancement ===== */
function revoEnhanceHeroStage(roleKey, buildScale, titleFx) {
  const wrap = document.getElementById('avatarSvgWrap');
  if (!wrap) return;

  const key = String(roleKey || 'ceo').toLowerCase();
  const asset = REVO_V6_ROLE_ASSETS[key] || REVO_V6_ROLE_ASSETS.ceo;
  const roleBucket = (key === 'intellect' || key === 'engineer') ? 'engineer'
    : (key === 'spiritual' || key === 'teacher') ? 'teacher'
    : (key === 'body' || key === 'hunter') ? 'hunter' : 'ceo';
  const pct = Math.round((buildScale || 0) * 100);
  const buildLabel = pct >= 75 ? '君主重裝體格' : (pct >= 40 ? '倒三角運動員' : '精瘦獵手體態');
  const scaleCss = (0.95 + (buildScale || 0) * 0.11).toFixed(3);

  const fxClasses = ['role-' + roleBucket];
  const fxTags = [];
  if (titleFx) {
    if (titleFx.streak) { fxClasses.push('fx-streak'); fxTags.push({ t: '🔥 連勝烈焰框', gold: true }); }
    if (titleFx.water) { fxClasses.push('fx-water'); fxTags.push({ t: '💧 水波光環', gold: false }); }
    if (titleFx.early) { fxTags.push({ t: '🌙 午夜光環', gold: false }); }
    if (titleFx.prot) { fxTags.push({ t: '⚡ 金核脈動', gold: true }); }
    if (titleFx.mind) { fxClasses.push('fx-mind'); fxTags.push({ t: '✨ 靜謐星流', gold: false }); }
    if (titleFx.sport_wk) { fxTags.push({ t: '⚡ 疾風電弧', gold: true }); }
  }

  // Test if static portrait or MP4 exists; keep existing SVG as instant seamless fallback
  const fallbackSvg = wrap.innerHTML;
  const probe = new Image();
  probe.onload = () => {
    const fxStripHtml = fxTags.length
      ? `<div class="revo-fx-strip">${fxTags.map(x => `<span class="revo-fx-tag ${x.gold ? 'gold' : ''}">${x.t}</span>`).join('')}</div>`
      : '';

    wrap.innerHTML = `
      <div class="revo-hero-frame ${fxClasses.join(' ')}" style="--revo-build-scale:${scaleCss};">
        <div class="revo-hero-ring"></div>
        <img class="revo-hero-media" id="revoHeroImg" src="${asset.img}" alt="${asset.title}" />
        <div class="revo-role-fx"></div>
        <div class="revo-hero-vignette"></div>
        <div class="revo-aura-layer"></div>
        <div class="revo-build-pill">BUILD ${pct}% · ${buildLabel}</div>
      </div>
      ${fxStripHtml}
    `;

    // Upgrade seamlessly to smooth muted MP4 loop if present
    fetch(asset.mp4, { method: 'HEAD' }).then(res => {
      if (!res.ok) return;
      const frame = wrap.querySelector('.revo-hero-frame');
      const imgEl = wrap.querySelector('#revoHeroImg');
      if (!frame || !imgEl) return;
      const vid = document.createElement('video');
      vid.className = 'revo-hero-media';
      vid.src = asset.mp4;
      vid.poster = asset.img;
      vid.autoplay = true;
      vid.loop = true;
      vid.muted = true;
      vid.playsInline = true;
      vid.setAttribute('playsinline', '');
      vid.setAttribute('muted', '');
      vid.oncanplay = () => {
        if (imgEl.parentNode === frame) imgEl.replaceWith(vid);
        vid.play().catch(() => {});
      };
    }).catch(() => {});
  };
  probe.onerror = () => {
    // Keep existing SVG cleanly if artwork hasn't been synced into assets/ yet
    if (fxTags.length && !wrap.querySelector('.revo-fx-strip')) {
      wrap.innerHTML = fallbackSvg + `<div class="revo-fx-strip">${fxTags.map(x => `<span class="revo-fx-tag ${x.gold ? 'gold' : ''}">${x.t}</span>`).join('')}</div>`;
    }
  };
  probe.src = asset.img;
}

/* ===== Hook Into R.EVO Lifecycle Without Breaking Existing Functions ===== */
document.addEventListener('DOMContentLoaded', () => {
  // Hook revoGoal to fire 60fps homing energy orbs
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

  // Hook revoShowInjectResult to fire shockwave burst
  if (typeof window.revoShowInjectResult === 'function') {
    const origInject = window.revoShowInjectResult;
    window.revoShowInjectResult = function () {
      RevoFxV6.fireShockwave(false);
      return origInject.apply(this, arguments);
    };
  }

  // Hook revoShowRankUp to fire supernova burst
  if (typeof window.revoShowRankUp === 'function') {
    const origRank = window.revoShowRankUp;
    window.revoShowRankUp = function () {
      RevoFxV6.fireShockwave(true);
      return origRank.apply(this, arguments);
    };
  }
});
