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

function _getRevoAudioCtx() {
  if (!_revoAudioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) _revoAudioCtx = new Ctx();
  }
  if (_revoAudioCtx && _revoAudioCtx.state === 'suspended') {
    _revoAudioCtx.resume().catch(() => {});
  }
  return _revoAudioCtx;
}

/* ===== Optional Web Audio Deep-Space Ambient Drone (Zero Audio Files) ===== */
function revoStartAmbient() {
  if (!REVO_PREFS.ambient || _revoAmbientNodes) return;
  try {
    const ctx = _getRevoAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.linearRampToValueAtTime(0.026, now + 1.4);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(190, now);
    filter.Q.setValueAtTime(1.2, now);

    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(55.0, now);

    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(82.41, now);
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.35, now);

    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(0.14, now);
    const lfoGain = ctx.createGain();
    lfoGain.gain.setValueAtTime(36, now);
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);

    osc1.connect(filter);
    osc2.connect(g2);
    g2.connect(filter);
    filter.connect(master);
    master.connect(ctx.destination);

    osc1.start(now);
    osc2.start(now);
    lfo.start(now);

    _revoAmbientNodes = { osc1, osc2, lfo, master };
  } catch (e) {}
}

function revoStopAmbient() {
  if (!_revoAmbientNodes) return;
  try {
    const ctx = _revoAudioCtx;
    const { osc1, osc2, lfo, master } = _revoAmbientNodes;
    _revoAmbientNodes = null;
    if (ctx) {
      const now = ctx.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), now);
      master.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
      setTimeout(() => {
        try { osc1.stop(); osc2.stop(); lfo.stop(); } catch (e) {}
      }, 500);
    } else {
      osc1.stop(); osc2.stop(); lfo.stop();
    }
  } catch (e) {
    _revoAmbientNodes = null;
  }
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    revoStopAmbient();
  } else if (document.visibilityState === 'visible' && REVO_PREFS.ambient && _revoBootState.entered) {
    revoStartAmbient();
  }
});

function revoHaptic(tier) {
  if (!REVO_PREFS.haptic) return;
  try {
    const lbl = document.getElementById('revoHapticWrap');
    if (lbl) lbl.click();
    if (navigator.vibrate) {
      if (tier === 'awaken') navigator.vibrate([15, 25, 22]);
      else if (tier === 'nav' || tier === 'switch' || tier === 'plus' || tier === 'minus') navigator.vibrate(9);
      else if (tier === 'goal') navigator.vibrate([12, 26, 16]);
      else if (tier === 'save') navigator.vibrate([18, 32, 22]);
      else if (tier === 'rank') navigator.vibrate([25, 42, 25, 42, 60]);
    }
  } catch (e) {}
}

function revoSfx(tier) {
  if (!REVO_PREFS.sfx) return;
  const ctx = _getRevoAudioCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const tone = (freq, start, dur, vol, type, endFreq) => {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, now + start);
    if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, now + start + dur);
    g.gain.setValueAtTime(0.0008, now + start);
    g.gain.linearRampToValueAtTime(vol, now + start + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0008, now + start + dur);
    o.connect(g);
    g.connect(ctx.destination);
    o.start(now + start);
    o.stop(now + start + dur + 0.025);
  };

  if (tier === 'awaken') {
    tone(73.42, 0, 0.56, 0.11, 'sine', 110.0);
    tone(220.0, 0.05, 0.44, 0.055, 'triangle', 329.63);
    tone(440.0, 0.14, 0.42, 0.045, 'sine', 659.25);
  } else if (tier === 'nav' || tier === 'switch') {
    tone(240, 0, 0.032, 0.05, 'triangle', 180);
  } else if (tier === 'plus') {
    tone(620, 0, 0.045, 0.068, 'sine', 780);
  } else if (tier === 'minus') {
    tone(330, 0, 0.045, 0.058, 'sine', 250);
  } else if (tier === 'goal' || tier === 'success') {
    tone(587.33, 0, 0.11, 0.075, 'sine');
    tone(880.0, 0.065, 0.18, 0.082, 'sine');
    tone(1174.66, 0.13, 0.22, 0.055, 'sine');
  } else if (tier === 'save') {
    tone(392.0, 0, 0.14, 0.075, 'triangle');
    tone(523.25, 0.075, 0.19, 0.085, 'sine');
    tone(783.99, 0.15, 0.25, 0.09, 'sine');
  } else if (tier === 'rank' || tier === 'rankup') {
    tone(110.0, 0, 0.36, 0.11, 'sawtooth', 75);
    tone(523.25, 0.08, 0.22, 0.088, 'triangle');
    tone(659.25, 0.20, 0.25, 0.088, 'triangle');
    tone(1046.5, 0.34, 0.46, 0.105, 'sine');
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
  }, 260);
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
    fill.style.transition = 'width 0.45s cubic-bezier(0.22, 1, 0.36, 1)';
    fill.style.width = _revoBootState.dataReady ? '100%' : '78%';
  }
  if (_revoBootState.dataReady) {
    setTimeout(_revoFinishBootLoader, 480);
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
    }, 580);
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
      btn.textContent = '已離線暫存（待自動同步）';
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

/* ===== Blue-Gold Energy Injection Overlay & Rank-Up Modal ===== */
function revoCaptureSnapshot() {
  try {
    if (typeof STATE === 'undefined' || !STATE || !STATE.roles) return null;
    const snap = {};
    Object.keys(STATE.roles).forEach(k => {
      const r = STATE.roles[k];
      snap[k] = { level: r.level || 1, xp: r.xp || 0, title: r.rank_title || r.title || '' };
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
  let leveledUpRole = null;
  let gapText = isOffline
    ? '已離線暫存佇列，恢復連線後將自動寫入試算表'
    : '已同步寫入 Google Sheets 並推進四大身份進度';

  const bars = { ceo: 72, body: 68, intellect: 78, spiritual: 60 };

  try {
    if (newData && newData.roles) {
      const roles = newData.roles;
      const ceo = roles.ceo || roles.overall || Object.values(roles)[0];
      if (prevSnap && ceo) {
        const prevCeo = prevSnap.ceo || prevSnap.overall;
        if (prevCeo && typeof ceo.xp === 'number' && ceo.xp > prevCeo.xp) {
          xpGain = Math.round(ceo.xp - prevCeo.xp);
        }
        Object.keys(roles).forEach(k => {
          if (!leveledUpRole && prevSnap[k] && roles[k].level > prevSnap[k].level) {
            leveledUpRole = {
              name: k.toUpperCase(),
              from: prevSnap[k].level,
              to: roles[k].level,
              title: roles[k].rank_title || roles[k].title || '新階段解鎖'
            };
          }
        });
      }
      if (ceo && typeof ceo.progress_pct === 'number') bars.ceo = Math.round(ceo.progress_pct);
      if (roles.body && typeof roles.body.progress_pct === 'number') bars.body = Math.round(roles.body.progress_pct);
      if (roles.intellect && typeof roles.intellect.progress_pct === 'number') bars.intellect = Math.round(roles.intellect.progress_pct);
      if (roles.spiritual && typeof roles.spiritual.progress_pct === 'number') bars.spiritual = Math.round(roles.spiritual.progress_pct);

      if (!isOffline && ceo && typeof ceo.xp_to_next === 'number' && ceo.xp_to_next > 0) {
        gapText = `距離 Lv.${(ceo.level || 1) + 1} 尚需 ${Math.round(ceo.xp_to_next)} XP`;
      }
    }
  } catch (e) {}

  revoFeedback('save');

  const tagEl = document.getElementById('revoInjectTag');
  const xpEl = document.getElementById('revoInjectXp');
  const gapEl = document.getElementById('revoInjectGap');
  if (tagEl) tagEl.textContent = isOffline ? '[ R.EVO // 離線能量暫存 ]' : '[ R.EVO // 進化能量已注入 ]';
  if (xpEl) xpEl.textContent = `+${xpGain} XP`;
  if (gapEl) gapEl.textContent = leveledUpRole ? `能量滿溢，即將觸發 Lv.${leveledUpRole.to} 覺醒` : gapText;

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
      if (b) b.style.width = Math.min(100, Math.max(8, pct)) + '%';
      if (t) t.textContent = Math.min(100, Math.max(0, pct)) + '%';
    });
  }, 80);

  setTimeout(() => {
    ov.classList.remove('show');
    if (leveledUpRole) {
      revoShowRankUp(leveledUpRole.from, leveledUpRole.to, leveledUpRole.title);
    }
  }, 2050);
}

function revoShowRankUp(fromLv, toLv, newTitle) {
  const modal = document.getElementById('revoRankModal');
  if (!modal) return;
  const jump = document.getElementById('revoRankJump');
  const ttl = document.getElementById('revoRankTitle');
  if (jump) jump.textContent = `Lv.${fromLv} → Lv.${toLv}`;
  if (ttl) ttl.textContent = newTitle ? `解鎖新稱號：${newTitle}` : '階段突破 · 進化完成';
  modal.classList.add('show');
  revoFeedback('rank');
}

function revoCloseRankUp() {
  const modal = document.getElementById('revoRankModal');
  if (modal) modal.classList.remove('show');
  revoFeedback('nav');
}

function revoDemoRankUp() {
  const curLv = (typeof STATE !== 'undefined' && STATE?.roles?.ceo?.level) || 11;
  revoShowRankUp(curLv, curLv + 1, '遠航決策者');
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
