/* =========================================================
 * R.EVO v7.4 UX & Audio Engine
 * - 3-Stage Boot Controller (Cover Page -> 0.6s Halo -> Shimmer Loader)
 * - 3-Tier Web Audio SFX + Optional Zero-File Deep-Space Ambient Drone
 * - iOS 17.4+ Taptic Engine Haptics
 * - 5-Tab Navigation + Overview-Only Top Identity Dock
 * - Single-Row Stepper Sync & Dynamic +XP Floating Save Bar
 * - Blue-Gold Energy Injection HUD & Full-Screen Rank-Up Modal
 * ========================================================= */

const REVO_PREFS_KEY = 'revo_ux_prefs_v2';
let REVO_PREFS = { sfx: true, haptic: true, cover: true, ambient: false };
let _revoAudioCtx = null;
let _revoAmbientNodes = null;
let _revoLastDataTab = 'gym';
let _revoActiveMainTab = 'overview';
let _revoBootState = { entered: false, dataReady: false, loaderShown: false, done: false };

(function loadRevoPrefs() {
  try {
    const raw = localStorage.getItem(REVO_PREFS_KEY) || localStorage.getItem('revo_ux_prefs_v1');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (typeof parsed.sfx === 'boolean') REVO_PREFS.sfx = parsed.sfx;
      if (typeof parsed.haptic === 'boolean') REVO_PREFS.haptic = parsed.haptic;
      if (typeof parsed.cover === 'boolean') REVO_PREFS.cover = parsed.cover;
      if (typeof parsed.ambient === 'boolean') REVO_PREFS.ambient = parsed.ambient;
    }
  } catch (e) {}
})();

function saveRevoPrefs() {
  try { localStorage.setItem(REVO_PREFS_KEY, JSON.stringify(REVO_PREFS)); } catch (e) {}
}

let _revoMasterGain = null;
let _revoMasterLP = null;
let _revoNoiseBuf = null;

function _getRevoAudioCtx() {
  if (!_revoAudioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) {
      _revoAudioCtx = new Ctx();
      _revoMasterLP = _revoAudioCtx.createBiquadFilter();
      _revoMasterLP.type = 'lowpass';
      _revoMasterLP.frequency.setValueAtTime(1400, _revoAudioCtx.currentTime);
      _revoMasterLP.Q.setValueAtTime(0.7, _revoAudioCtx.currentTime);

      _revoMasterGain = _revoAudioCtx.createGain();
      _revoMasterGain.gain.setValueAtTime(1.0, _revoAudioCtx.currentTime);

      _revoMasterLP.connect(_revoMasterGain);
      _revoMasterGain.connect(_revoAudioCtx.destination);
    }
  }
  if (_revoAudioCtx && _revoAudioCtx.state === 'suspended' && document.visibilityState === 'visible') {
    _revoAudioCtx.resume().catch(() => {});
  }
  return _revoAudioCtx;
}

function _getRevoNoiseBuffer(ctx) {
  if (_revoNoiseBuf && _revoNoiseBuf.sampleRate === ctx.sampleRate) return _revoNoiseBuf;
  const len = Math.floor(ctx.sampleRate * 0.04);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.32));
  }
  _revoNoiseBuf = buf;
  return buf;
}

/* ===== Optional Web Audio Deep-Space Ambient Drone (Harmonic Root: A1 / E2) ===== */
function revoStartAmbient() {
  if (!REVO_PREFS.ambient || _revoAmbientNodes || document.visibilityState !== 'visible') return;
  try {
    const ctx = _getRevoAudioCtx();
    if (!ctx || !_revoMasterLP) return;
    const now = ctx.currentTime;
    const ambGain = ctx.createGain();
    ambGain.gain.setValueAtTime(0.0001, now);
    ambGain.gain.linearRampToValueAtTime(0.026, now + 1.5);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(185, now);
    filter.Q.setValueAtTime(1.1, now);

    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(55.0, now);

    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(82.41, now);
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.32, now);

    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(0.13, now);
    const lfoGain = ctx.createGain();
    lfoGain.gain.setValueAtTime(32, now);
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);

    osc1.connect(filter);
    osc2.connect(g2);
    g2.connect(filter);
    filter.connect(ambGain);
    ambGain.connect(_revoMasterLP);

    osc1.start(now);
    osc2.start(now);
    lfo.start(now);

    _revoAmbientNodes = { osc1, osc2, lfo, master: ambGain };
  } catch (e) {}
}

function revoStopAmbient(immediate) {
  if (!_revoAmbientNodes) return;
  try {
    const ctx = _revoAudioCtx;
    const { osc1, osc2, lfo, master } = _revoAmbientNodes;
    _revoAmbientNodes = null;
    if (ctx) {
      const now = ctx.currentTime;
      const stopDelay = immediate ? 0.055 : 0.36;
      master.gain.cancelScheduledValues(now);
      master.gain.setTargetAtTime(0.00001, now, immediate ? 0.01 : 0.08);
      osc1.stop(now + stopDelay);
      osc2.stop(now + stopDelay);
      lfo.stop(now + stopDelay);
    } else {
      osc1.stop(); osc2.stop(); lfo.stop();
    }
  } catch (e) {
    _revoAmbientNodes = null;
  }
}

/* ===== Bidirectional iOS Zero-Glitch Audio Lifecycle (Tear-Down on Leave, Clean Rebuild on Return) ===== */
let _revoReturnTimer = null;

function _revoMuteOnLeave() {
  if (_revoReturnTimer) { clearTimeout(_revoReturnTimer); _revoReturnTimer = null; }
  try {
    if (_revoAmbientNodes) {
      const { osc1, osc2, lfo, master } = _revoAmbientNodes;
      _revoAmbientNodes = null;
      try { master.gain.value = 0; master.disconnect(); } catch (e) {}
      try { osc1.stop(); osc2.stop(); lfo.stop(); } catch (e) {}
    }
    if (_revoMasterGain) {
      try { _revoMasterGain.gain.value = 0; _revoMasterGain.disconnect(); } catch (e) {}
      _revoMasterGain = null;
    }
    _revoMasterLP = null;
    _revoNoiseBuf = null;
    if (_revoAudioCtx) {
      const oldCtx = _revoAudioCtx;
      _revoAudioCtx = null;
      try { oldCtx.close().catch(() => {}); } catch (e) {}
    }
  } catch (e) {}
}

let _revoNeedTapResume = false;
let _revoEdgePreMuted = false;

function _revoEnsureAmbientOnGesture() {
  if (!_revoNeedTapResume) return;
  _revoNeedTapResume = false;
  if (document.visibilityState === 'visible' && REVO_PREFS.ambient && _revoBootState.entered && !_revoAmbientNodes) {
    revoStartAmbient();
  }
}

function _revoRestoreOnReturn() {
  if (_revoReturnTimer) { clearTimeout(_revoReturnTimer); _revoReturnTimer = null; }
  _revoEdgePreMuted = false;
  if (!REVO_PREFS.ambient || !_revoBootState.entered) return;
  _revoNeedTapResume = true;
  _revoReturnTimer = setTimeout(() => {
    _revoReturnTimer = null;
    if (document.visibilityState === 'visible' && REVO_PREFS.ambient && _revoBootState.entered && !_revoAmbientNodes) {
      revoStartAmbient();
      if (_revoAudioCtx && _revoAudioCtx.state === 'running') _revoNeedTapResume = false;
    }
  }, 480);
}

// iOS Home-Bar bottom-edge swipe pre-fade (cuts ambient 30ms before iOS fires visibilitychange)
window.addEventListener('touchstart', (e) => {
  if (_revoNeedTapResume) _revoEnsureAmbientOnGesture();
  try {
    const t = e.touches && e.touches[0];
    if (t && t.clientY >= window.innerHeight - 40 && _revoAmbientNodes && _revoAudioCtx) {
      _revoEdgePreMuted = true;
      const now = _revoAudioCtx.currentTime;
      _revoAmbientNodes.master.gain.cancelScheduledValues(now);
      _revoAmbientNodes.master.gain.setTargetAtTime(0.00001, now, 0.008);
    }
  } catch (err) {}
}, { capture: true, passive: true });

window.addEventListener('touchend', () => {
  if (_revoEdgePreMuted && document.visibilityState === 'visible') {
    _revoEdgePreMuted = false;
    setTimeout(() => {
      if (document.visibilityState === 'visible' && _revoAmbientNodes && _revoAudioCtx && REVO_PREFS.ambient) {
        const now = _revoAudioCtx.currentTime;
        _revoAmbientNodes.master.gain.cancelScheduledValues(now);
        _revoAmbientNodes.master.gain.linearRampToValueAtTime(0.026, now + 0.45);
      }
    }, 220);
  }
}, { capture: true, passive: true });

window.addEventListener('pointerdown', _revoEnsureAmbientOnGesture, { capture: true, passive: true });

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') _revoMuteOnLeave();
  else if (document.visibilityState === 'visible') _revoRestoreOnReturn();
});
window.addEventListener('pagehide', _revoMuteOnLeave);
document.addEventListener('freeze', _revoMuteOnLeave);

function revoHaptic(tier) {
  if (!REVO_PREFS.haptic) return;
  try {
    const lbl = document.getElementById('revoHapticWrap');
    if (lbl) lbl.click();
    if (navigator.vibrate) {
      if (tier === 'awaken') navigator.vibrate([12, 22, 16]);
      else if (tier === 'nav' || tier === 'switch' || tier === 'plus' || tier === 'minus') navigator.vibrate(8);
      else if (tier === 'goal' || tier === 'save') navigator.vibrate([10, 24, 14]);
      else if (tier === 'rank' || tier === 'rankup') navigator.vibrate([18, 32, 24]);
    }
  } catch (e) {}
}

/* ===== Zero-Game Deep-Ocean Minimalist Instrument SFX (Key: A1/E2/A2/E3) ===== */
function revoSfx(tier) {
  if (!REVO_PREFS.sfx || document.visibilityState !== 'visible') return;
  const ctx = _getRevoAudioCtx();
  if (!ctx || !_revoMasterLP) return;
  const now = ctx.currentTime;

  const sine = (freq, start, dur, vol, attack, endFreq, lpFreq) => {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(freq, now + start);
    if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, now + start + dur);
    const atk = Math.min(attack || 0.02, dur * 0.45);
    g.gain.setValueAtTime(0.0001, now + start);
    g.gain.linearRampToValueAtTime(vol, now + start + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);
    if (lpFreq) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(lpFreq, now + start);
      o.connect(f);
      f.connect(g);
    } else {
      o.connect(g);
    }
    g.connect(_revoMasterLP);
    o.start(now + start);
    o.stop(now + start + dur + 0.04);
  };

  const glassTap = (centerFreq, vol) => {
    try {
      const src = ctx.createBufferSource();
      src.buffer = _getRevoNoiseBuffer(ctx);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(centerFreq, now);
      bp.Q.setValueAtTime(2.6, now);
      const g = ctx.createGain();
      g.gain.setValueAtTime(vol, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.022);
      src.connect(bp);
      bp.connect(g);
      g.connect(_revoMasterLP);
      src.start(now);
      src.stop(now + 0.028);
    } catch (e) {}
  };

  if (tier === 'awaken') {
    // Calm deep-ocean harmonic breath (PS5 / luxury cabin reveal, same key as ambient)
    sine(55.0, 0.0, 1.35, 0.055, 0.36, null, 280);
    sine(82.41, 0.04, 1.30, 0.036, 0.38, null, 340);
    sine(110.0, 0.10, 1.25, 0.028, 0.40, null, 460);
    sine(164.81, 0.16, 1.15, 0.018, 0.42, null, 620);
  } else if (tier === 'nav' || tier === 'switch') {
    // VisionOS frosted-glass micro-tactile
    glassTap(680, 0.022);
    sine(164.81, 0.0, 0.036, 0.024, 0.005, 110.0, 520);
  } else if (tier === 'plus') {
    // Luxury watch damped detent (+)
    glassTap(780, 0.024);
    sine(196.0, 0.0, 0.032, 0.026, 0.004, 220.0, 620);
  } else if (tier === 'minus') {
    // Luxury watch damped detent (-)
    glassTap(540, 0.020);
    sine(146.83, 0.0, 0.032, 0.024, 0.004, 123.47, 480);
  } else if (tier === 'goal' || tier === 'success' || tier === 'save') {
    // Calm singing-bowl / Apple Pay crystal resonance (no game arpeggio)
    sine(220.0, 0.0, 0.62, 0.036, 0.03, null, 820);
    sine(329.63, 0.05, 0.72, 0.024, 0.04, null, 920);
  } else if (tier === 'rank' || tier === 'rankup') {
    // Noble deep-ocean harmonic bloom
    sine(110.0, 0.0, 1.10, 0.042, 0.14, null, 480);
    sine(164.81, 0.08, 1.05, 0.030, 0.16, null, 660);
    sine(220.0, 0.16, 1.00, 0.026, 0.18, null, 840);
    sine(329.63, 0.24, 0.95, 0.020, 0.20, null, 980);
  }
}

function revoFeedback(tier) {
  revoSfx(tier);
  revoHaptic(tier);
}

function toggleRevoPref(key, btn) {
  REVO_PREFS[key] = !REVO_PREFS[key];
  saveRevoPrefs();
  if (btn) btn.classList.toggle('on', REVO_PREFS[key]);
  if (key === 'ambient') {
    if (REVO_PREFS.ambient) revoStartAmbient();
    else revoStopAmbient();
  }
  revoFeedback('nav');
}

function syncRevoPrefUI() {
  const sfxBtn = document.getElementById('swRevoSfx');
  const hapBtn = document.getElementById('swRevoHaptic');
  const covBtn = document.getElementById('swRevoCover');
  const ambBtn = document.getElementById('swRevoAmbient');
  if (sfxBtn) sfxBtn.classList.toggle('on', REVO_PREFS.sfx);
  if (hapBtn) hapBtn.classList.toggle('on', REVO_PREFS.haptic);
  if (covBtn) covBtn.classList.toggle('on', REVO_PREFS.cover);
  if (ambBtn) ambBtn.classList.toggle('on', REVO_PREFS.ambient);
}

/* ===== 3-Stage Boot Controller ===== */
function _revoFinishBootLoader() {
  if (_revoBootState.done) return;
  _revoBootState.done = true;
  const loader = document.getElementById('revoBootLoader');
  const fill = document.getElementById('revoBootFill');
  if (fill) fill.style.width = '100%';
  setTimeout(() => {
    if (loader) loader.classList.remove('active');
    document.body.classList.remove('revo-booting');
  }, 420);
}

function _revoShowBootLoader() {
  const loader = document.getElementById('revoBootLoader');
  const fill = document.getElementById('revoBootFill');
  if (!loader) { _revoBootState.done = true; document.body.classList.remove('revo-booting'); return; }
  _revoBootState.loaderShown = true;
  loader.classList.add('active');
  if (fill) {
    fill.style.transition = 'none';
    fill.style.width = '12%';
    void fill.offsetWidth;
    fill.style.transition = 'width 0.72s cubic-bezier(0.22, 1, 0.36, 1)';
    fill.style.width = _revoBootState.dataReady ? '100%' : '76%';
  }
  if (_revoBootState.dataReady) {
    setTimeout(_revoFinishBootLoader, 680);
  }
  setTimeout(() => { if (!_revoBootState.done) _revoFinishBootLoader(); }, 6000);
}

function revoEnterApp() {
  if (_revoBootState.entered) return;
  _revoBootState.entered = true;
  revoFeedback('awaken');
  if (REVO_PREFS.ambient) revoStartAmbient();

  const cover = document.getElementById('revoCover');
  if (cover) {
    cover.classList.add('expanding');
    setTimeout(() => {
      cover.classList.add('hidden');
      _revoShowBootLoader();
    }, 520);
  } else {
    _revoShowBootLoader();
  }
}

function revoNotifyDataReady() {
  _revoBootState.dataReady = true;
  if (_revoBootState.loaderShown && !_revoBootState.done) {
    setTimeout(_revoFinishBootLoader, 240);
  }
}

function revoReplayCover() {
  const cover = document.getElementById('revoCover');
  const loader = document.getElementById('revoBootLoader');
  if (!cover) return;
  document.body.classList.add('revo-booting');
  _revoBootState.entered = false;
  _revoBootState.loaderShown = false;
  _revoBootState.done = false;
  if (loader) loader.classList.remove('active');
  cover.classList.remove('hidden', 'expanding');
  revoFeedback('nav');
}

/* ===== 5-Tab Navigation + Top Identity Dock Visibility ===== */
function revoUpdateTopDockVisibility(panelId) {
  _revoActiveMainTab = panelId || _revoActiveMainTab || 'overview';
  const dock = document.getElementById('v7TopDock');
  if (dock) {
    dock.classList.toggle('is-compact', _revoActiveMainTab !== 'overview');
  }
}

function revoSwitchMain(id) {
  const isData = (id === 'data' || id === 'gym' || id === 'inbody' || id === 'weekly');
  const targetPanel = isData ? (id === 'data' ? _revoLastDataTab : id) : id;
  if (isData && id !== 'data') _revoLastDataTab = id;

  if (typeof switchTabById === 'function') {
    switchTabById(targetPanel);
  }

  const navKey = isData ? 'data' : id;
  document.querySelectorAll('#mobileNav button').forEach(b => {
    b.classList.toggle('active', b.dataset.tab === navKey);
  });

  const seg = document.getElementById('revoDataSeg');
  if (seg) {
    seg.style.display = isData ? 'grid' : 'none';
    seg.querySelectorAll('button').forEach(b => {
      b.classList.toggle('active', b.dataset.sub === targetPanel);
    });
  }

  const dock = document.getElementById('revoSaveDock');
  if (dock) dock.classList.toggle('show', targetPanel === 'daily');

  revoUpdateTopDockVisibility(targetPanel);
  revoFeedback('nav');
}

function revoSwitchDataSub(subId) {
  _revoLastDataTab = subId;
  revoSwitchMain(subId);
}

/* ===== Tidy Single-Row Steppers & Live XP Sync ===== */
function _revoNum(id) {
  const el = document.getElementById(id);
  if (!el || el.value === '') return 0;
  const n = parseFloat(el.value);
  return isNaN(n) ? 0 : n;
}

function revoStep(inputId, delta, dec) {
  const el = document.getElementById(inputId);
  if (!el) return;
  const cur = _revoNum(inputId);
  const next = Math.max(0, cur + delta);
  el.value = dec > 0 ? Number(next.toFixed(dec)) : Math.round(next);
  revoFeedback(delta >= 0 ? 'plus' : 'minus');
  if (typeof updateLiveDailyPreview === 'function') updateLiveDailyPreview();
  revoSyncStepperUI();
}

function revoGoal(inputId, targetVal, rowId) {
  const el = document.getElementById(inputId);
  if (!el) return;
  const cur = _revoNum(inputId);
  el.value = Math.max(cur, targetVal);
  revoFeedback('goal');
  if (typeof updateLiveDailyPreview === 'function') updateLiveDailyPreview();
  revoSyncStepperUI();
  const row = document.getElementById(rowId);
  if (row) {
    row.classList.add('flash');
    setTimeout(() => row.classList.remove('flash'), 500);
  }
}

function revoGetTargets() {
  const st = (typeof STATE !== 'undefined' && STATE && STATE.targets) || {};
  return {
    water: st.water || 3.0,
    protein: st.protein || 110,
    activity: st.activity || 1.0,
    deep_work: st.deep_work || 1.0,
    meditation_min: st.meditation_min || 10,
    german_min: st.german_min || 10
  };
}

function revoEstimateDailyXp() {
  const t = revoGetTargets();
  const w = _revoNum('d_water');
  const p = _revoNum('d_breakfast') + _revoNum('d_lunch') + _revoNum('d_dinner') + _revoNum('d_shake');
  const dw = _revoNum('d_deep_work');
  const rd = _revoNum('d_read');
  const sp = _revoNum('d_sport');
  const md = _revoNum('d_meditation');
  const de = _revoNum('d_german');
  const ins = (document.getElementById('d_insight')?.value || '').trim().length > 0 ? 15 : 0;

  return (
    Math.round(Math.min(1.2, w / t.water) * 30) +
    Math.round(Math.min(1.15, p / t.protein) * 35) +
    Math.round(Math.min(1.5, dw / t.deep_work) * 35) +
    Math.round(Math.min(1.5, rd / 0.5) * 25) +
    Math.round(Math.min(1.5, sp / t.activity) * 35) +
    Math.round(Math.min(1.2, md / t.meditation_min) * 20) +
    Math.round(Math.min(1.2, de / t.german_min) * 20) +
    ins
  );
}

function revoSyncStepperUI() {
  const t = revoGetTargets();
  const rows = [
    { id: 'd_water', row: 'rs-water', val: 'rv-water', goal: t.water, unit: 'L', dec: 2 },
    { id: 'd_deep_work', row: 'rs-dw', val: 'rv-dw', goal: t.deep_work, unit: 'hr', dec: 2 },
    { id: 'd_read', row: 'rs-read', val: 'rv-read', goal: 0.5, unit: 'hr', dec: 2 },
    { id: 'd_sport', row: 'rs-sport', val: 'rv-sport', goal: t.activity, unit: 'hr', dec: 2 },
    { id: 'd_meditation', row: 'rs-med', val: 'rv-med', goal: t.meditation_min, unit: 'm', dec: 0 },
    { id: 'd_german', row: 'rs-de', val: 'rv-de', goal: t.german_min, unit: 'm', dec: 0 }
  ];

  rows.forEach(r => {
    const v = _revoNum(r.id);
    const met = v >= r.goal;
    const rowEl = document.getElementById(r.row);
    const valEl = document.getElementById(r.val);
    if (valEl) {
      const disp = r.dec > 0 ? Number(v.toFixed(r.dec)) : Math.round(v);
      valEl.innerHTML = `進度 <strong>${disp} / ${r.goal}${r.unit}</strong>`;
    }
    if (rowEl) {
      rowEl.classList.toggle('met', met);
      const gBtn = rowEl.querySelector('.revo-goal-btn');
      if (gBtn) gBtn.textContent = met ? '已達標' : '一鍵達標';
    }
  });

  const bf = _revoNum('d_breakfast'), ln = _revoNum('d_lunch'), dn = _revoNum('d_dinner'), sk = _revoNum('d_shake');
  const pTot = Math.round(bf + ln + dn + sk);
  const pSum = document.getElementById('revoProtSummary');
  if (pSum) pSum.textContent = `${pTot} / ${t.protein} g（早 ${Math.round(bf)} · 午 ${Math.round(ln)} · 晚 ${Math.round(dn)} · 粉 ${Math.round(sk)}）`;

  const estXp = revoEstimateDailyXp();
  const label = `注入今日進化數據（+${estXp} XP）`;
  if (_revoSaveState === 'idle') {
    const dockBtn = document.getElementById('revoSaveBtn');
    const formBtn = document.getElementById('dailyBtn');
    if (dockBtn && !dockBtn.disabled) dockBtn.textContent = label;
    if (formBtn && !formBtn.disabled) formBtn.textContent = label;
  }
}

let _revoSaveState = 'idle';
let _revoSaveResetTimer = null;

function revoSetSaveBtnState(state, detail) {
  _revoSaveState = state || 'idle';
  if (_revoSaveResetTimer) {
    clearTimeout(_revoSaveResetTimer);
    _revoSaveResetTimer = null;
  }
  const btns = [
    document.getElementById('revoSaveBtn'),
    document.getElementById('dailyBtn')
  ].filter(Boolean);

  btns.forEach(btn => {
    btn.classList.remove('is-loading', 'is-success', 'is-offline', 'is-error', 'charging');
    if (_revoSaveState === 'loading') {
      btn.disabled = true;
      btn.classList.add('is-loading');
      btn.innerHTML = '<span class="revo-spin"></span>正在同步至雲端...';
    } else if (_revoSaveState === 'success') {
      btn.disabled = true;
      btn.classList.add('is-success');
      btn.textContent = detail ? `已同步成功（${detail}）` : '已同步成功';
    } else if (_revoSaveState === 'offline') {
      btn.disabled = true;
      btn.classList.add('is-offline');
      btn.textContent = detail ? `已離線保存（${detail}）` : '已離線保存（待自動同步）';
    } else if (_revoSaveState === 'error') {
      btn.disabled = true;
      btn.classList.add('is-error');
      btn.textContent = detail || '同步失敗，請重試';
    } else {
      btn.disabled = false;
    }
  });

  if (_revoSaveState === 'success') {
    _revoSaveResetTimer = setTimeout(() => {
      revoSetSaveBtnState('idle');
      revoSyncStepperUI();
    }, 1800);
  } else if (_revoSaveState === 'offline' || _revoSaveState === 'error') {
    _revoSaveResetTimer = setTimeout(() => {
      revoSetSaveBtnState('idle');
      revoSyncStepperUI();
    }, 2200);
  } else if (_revoSaveState === 'idle') {
    revoSyncStepperUI();
  }
}

function revoTriggerDailySave() {
  if (_revoSaveState === 'loading') return;
  revoFeedback('nav');
  const form = document.getElementById('dailyForm');
  const dockBtn = document.getElementById('revoSaveBtn');
  if (dockBtn) {
    dockBtn.classList.add('charging');
    setTimeout(() => dockBtn.classList.remove('charging'), 680);
  }
  if (form) {
    if (typeof form.requestSubmit === 'function') form.requestSubmit();
    else document.getElementById('dailyBtn')?.click();
  }
}

/* ===== Deep-Ocean Energy Injection Overlay & Rank-Up / Evolution Ceremony ===== */
const _REVO_ROLE_KEYS = ['ceo', 'body', 'intellect', 'spiritual'];
const _REVO_ROLE_LABELS = {
  ceo: '全人 CEO',
  body: '體 · BODY',
  intellect: '智 · INTELLECT',
  spiritual: '心 · SPIRITUAL'
};

function _revoCleanRankTitle(name) {
  return String(name || '').replace(/^Rank\s*\d+\s*[·:\-]\s*/i, '').trim();
}

function _revoReadAllProgress(dataFallback) {
  const hud = (typeof window !== 'undefined' && window.__V7_HUD__ && window.__V7_HUD__.allProgress) || null;
  const roles = (dataFallback && dataFallback.roles) || (typeof STATE !== 'undefined' && STATE && STATE.roles) || null;
  const out = {};
  _REVO_ROLE_KEYS.forEach(k => {
    const p = (hud && hud[k]) || (roles && roles[k]) || null;
    if (!p) return;
    const rank = typeof p.rankIdx === 'number' ? p.rankIdx : (typeof p.rank === 'number' ? p.rank : 0);
    const xp = typeof p.totalXP === 'number' ? p.totalXP : (typeof p.xp === 'number' ? p.xp : 0);
    const xpToNext = (typeof p.xpPerLv === 'number' && typeof p.curLvXp === 'number')
      ? Math.max(0, p.xpPerLv - p.curLvXp)
      : (typeof p.xpToNext === 'number' ? p.xpToNext : (typeof p.xp_to_next === 'number' ? p.xp_to_next : 0));
    const title = _revoCleanRankTitle(p.curRankName || p.title || p.rank_title || '');
    out[k] = {
      rank: rank,
      level: typeof p.level === 'number' ? p.level : 1,
      xp: xp,
      lvPct: typeof p.lvPct === 'number' ? p.lvPct : (typeof p.progress_pct === 'number' ? p.progress_pct : 0),
      xpToNext: xpToNext,
      title: title
    };
  });
  return Object.keys(out).length ? out : null;
}

function revoCaptureSnapshot() {
  try {
    const cur = _revoReadAllProgress(null);
    if (!cur) return null;
    const snap = {};
    Object.keys(cur).forEach(k => {
      snap[k] = {
        rank: cur[k].rank,
        level: cur[k].level,
        xp: cur[k].xp,
        title: cur[k].title
      };
    });
    return snap;
  } catch (e) {
    return null;
  }
}

function revoShowInjectResult(prevSnap, newData, isOffline) {
  const ov = document.getElementById('revoInjectOverlay');
  if (!ov) return;

  let xpGain = revoEstimateDailyXp();
  let evolvedRole = null;
  let leveledUpRole = null;
  let gapText = isOffline
    ? '已離線暫存 · 恢復連線後自動同步'
    : '今日進化數據已同步';

  const bars = { ceo: 0, body: 0, intellect: 0, spiritual: 0 };

  try {
    const cur = _revoReadAllProgress(newData);
    if (cur) {
      const ceo = cur.ceo || Object.values(cur)[0];
      if (prevSnap && ceo) {
        const prevCeo = prevSnap.ceo;
        if (prevCeo && typeof ceo.xp === 'number' && ceo.xp > prevCeo.xp) {
          xpGain = Math.round(ceo.xp - prevCeo.xp);
        }
        _REVO_ROLE_KEYS.forEach(k => {
          if (!cur[k] || !prevSnap[k]) return;
          if (!evolvedRole && cur[k].rank > prevSnap[k].rank) {
            evolvedRole = {
              roleKey: k,
              fromRank: prevSnap[k].rank,
              toRank: cur[k].rank,
              title: cur[k].title || ''
            };
          }
          if (!leveledUpRole && cur[k].level > prevSnap[k].level) {
            leveledUpRole = {
              roleKey: k,
              from: prevSnap[k].level,
              to: cur[k].level,
              title: cur[k].title || ''
            };
          }
        });
      }
      _REVO_ROLE_KEYS.forEach(k => {
        if (cur[k] && typeof cur[k].lvPct === 'number') {
          bars[k] = Math.round(cur[k].lvPct);
        }
      });

      if (!isOffline && ceo && typeof ceo.xpToNext === 'number' && ceo.xpToNext > 0) {
        gapText = `距離 Lv.${(ceo.level || 1) + 1} 尚需 ${Math.round(ceo.xpToNext)} XP`;
      }
    }
  } catch (e) {}

  revoFeedback('save');

  const tagEl = document.getElementById('revoInjectTag');
  const xpEl = document.getElementById('revoInjectXp');
  const gapEl = document.getElementById('revoInjectGap');
  if (tagEl) tagEl.textContent = isOffline ? '離線紀錄已暫存' : '進化紀錄已注入';
  if (xpEl) xpEl.textContent = `+${xpGain} XP`;
  if (gapEl) {
    if (evolvedRole) gapEl.textContent = `能量滿溢 · 即將觸發 RANK ${evolvedRole.toRank} 階級進化`;
    else if (leveledUpRole) gapEl.textContent = `能量滿溢 · 即將觸發 Lv.${leveledUpRole.to} 等級提升`;
    else gapEl.textContent = gapText;
  }

  ov.classList.add('show');
  setTimeout(() => {
    const map = [
      ['revoMbCeo', 'revoMbCeoT', bars.ceo],
      ['revoMbBody', 'revoMbBodyT', bars.body],
      ['revoMbInt', 'revoMbIntT', bars.intellect],
      ['revoMbSpi', 'revoMbSpiT', bars.spiritual]
    ];
    map.forEach(([bId, tId, pct]) => {
      const b = document.getElementById(bId), t = document.getElementById(tId);
      const safePct = Math.min(100, Math.max(0, pct));
      if (b) b.style.width = Math.max(6, safePct) + '%';
      if (t) t.textContent = safePct + '%';
    });
  }, 80);

  setTimeout(() => {
    ov.classList.remove('show');
    if (evolvedRole) {
      revoShowEvolution(evolvedRole.roleKey, evolvedRole.fromRank, evolvedRole.toRank, evolvedRole.title);
    } else if (leveledUpRole) {
      revoShowRankUp(leveledUpRole.from, leveledUpRole.to, leveledUpRole.title);
    }
  }, 2050);
}

function revoShowRankUp(fromLv, toLv, newTitle) {
  const modal = document.getElementById('revoRankModal');
  if (!modal) return;
  modal.classList.remove('is-evolution');
  const kicker = document.getElementById('revoRankKicker');
  const jump = document.getElementById('revoRankJump');
  const ttl = document.getElementById('revoRankTitle');
  if (kicker) kicker.textContent = '等級提升 · LEVEL UP';
  if (jump) jump.textContent = `Lv.${fromLv} → Lv.${toLv}`;
  if (ttl) ttl.textContent = newTitle ? `稱號：${newTitle}` : '階段突破 · 持續進化';
  modal.classList.add('show');
  revoFeedback('rank');
}

function revoShowEvolution(roleKey, fromRank, toRank, newTitle) {
  const modal = document.getElementById('revoRankModal');
  if (!modal) return;
  const rk = _REVO_ROLE_LABELS[roleKey] ? roleKey : 'ceo';
  const clamped = Math.max(0, Math.min(5, Number(toRank) || 1));
  const base = (typeof window !== 'undefined' && window.__REVO_ASSET_BASE__) || './assets/v7/';
  const portrait = document.getElementById('revoRankPortrait');
  if (portrait) {
    portrait.src = `${base}${rk}-r${clamped}.jpg`;
    portrait.alt = `${_REVO_ROLE_LABELS[rk]} Rank ${clamped}`;
  }
  modal.classList.add('is-evolution');
  const kicker = document.getElementById('revoRankKicker');
  const jump = document.getElementById('revoRankJump');
  const ttl = document.getElementById('revoRankTitle');
  if (kicker) kicker.textContent = '階級進化 · RANK EVOLUTION';
  if (jump) jump.textContent = `RANK ${fromRank} → RANK ${clamped}`;
  if (ttl) {
    const roleLabel = _REVO_ROLE_LABELS[rk] || 'R.EVO';
    ttl.textContent = newTitle ? `${roleLabel} · 解鎖「${newTitle}」` : `${roleLabel} · 進階形態解鎖`;
  }
  modal.classList.add('show');
  revoFeedback('rank');
}

function revoCloseRankUp() {
  const modal = document.getElementById('revoRankModal');
  if (modal) modal.classList.remove('show', 'is-evolution');
  revoFeedback('nav');
}

function revoDemoLevelUp() {
  const rk = (typeof CONFIG !== 'undefined' && CONFIG && CONFIG.activeRole && _REVO_ROLE_LABELS[CONFIG.activeRole])
    ? CONFIG.activeRole
    : 'ceo';
  const curAll = _revoReadAllProgress(null);
  const cur = (curAll && curAll[rk]) || null;
  const curLv = (cur && typeof cur.level === 'number') ? cur.level : 11;
  const title = (cur && cur.title) || '啟程者';
  revoShowRankUp(curLv, curLv + 1, title);
}

function revoDemoRankUp() {
  const rk = (typeof CONFIG !== 'undefined' && CONFIG && CONFIG.activeRole && _REVO_ROLE_LABELS[CONFIG.activeRole])
    ? CONFIG.activeRole
    : 'ceo';
  const curAll = _revoReadAllProgress(null);
  const realRank = (curAll && curAll[rk] && typeof curAll[rk].rank === 'number') ? curAll[rk].rank : 0;
  const nextRank = Math.min(5, realRank + 1);
  const fromRank = nextRank > realRank ? realRank : Math.max(0, nextRank - 1);
  let nextTitle = '';
  try {
    if (typeof getRoleConfig === 'function') {
      const cfg = getRoleConfig(rk);
      const rObj = cfg && cfg.ranks && cfg.ranks[nextRank];
      if (rObj) nextTitle = _revoCleanRankTitle(rObj.name || rObj.title || '');
    }
  } catch (e) {}
  revoShowEvolution(rk, fromRank, nextRank, nextTitle || '進階形態');
}

/* ===== Auto-Hook into Existing Lifecycle ===== */
document.addEventListener('DOMContentLoaded', () => {
  syncRevoPrefUI();

  if (!REVO_PREFS.cover) {
    const cover = document.getElementById('revoCover');
    if (cover) cover.classList.add('hidden');
    _revoBootState.entered = true;
    _revoShowBootLoader();
  }

  if (typeof window.updateLiveDailyPreview === 'function') {
    const origPreview = window.updateLiveDailyPreview;
    window.updateLiveDailyPreview = function () {
      const r = origPreview.apply(this, arguments);
      revoSyncStepperUI();
      return r;
    };
  }
  if (typeof window.loadDayIntoForm === 'function') {
    const origLoad = window.loadDayIntoForm;
    window.loadDayIntoForm = function () {
      const r = origLoad.apply(this, arguments);
      setTimeout(revoSyncStepperUI, 30);
      return r;
    };
  }
  if (typeof window.addProtein === 'function') {
    const origProt = window.addProtein;
    window.addProtein = function (delta) {
      revoFeedback(delta >= 0 ? 'plus' : 'minus');
      const r = origProt.apply(this, arguments);
      revoSyncStepperUI();
      return r;
    };
  }
  if (typeof window.selectProteinMeal === 'function') {
    const origMeal = window.selectProteinMeal;
    window.selectProteinMeal = function () {
      revoFeedback('nav');
      return origMeal.apply(this, arguments);
    };
  }
  if (typeof window.toggleCategory === 'function') {
    const origCat = window.toggleCategory;
    window.toggleCategory = function () {
      revoFeedback('plus');
      return origCat.apply(this, arguments);
    };
  }
  if (typeof window.toggleFreezeTag === 'function') {
    const origFreeze = window.toggleFreezeTag;
    window.toggleFreezeTag = function () {
      revoFeedback('plus');
      return origFreeze.apply(this, arguments);
    };
  }

  revoSyncStepperUI();
});
