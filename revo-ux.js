/* =========================================================
 * R.EVO v8.1 UX & Audio Engine
 * - Signature Cover Page ("TAP TO ENTER") -> Shimmer Loader
 * - Minimalist Instrument SFX & iOS Taptic Engine Haptics
 * - Clean 4-Tab Navigation + Overview-Only Top Identity Bar
 * - Transparent Real-Time Daily XP Feedback (Single Source of Truth)
 * - Non-Blocking Save Toast + Real Level-Up / Rank Evolution Modal Only
 * ========================================================= */

const REVO_PREFS_KEY = 'revo_ux_prefs_v2';
let REVO_PREFS = { sfx: true, haptic: true, cover: true };
let _revoAudioCtx = null;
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
    sine(55.0, 0.0, 1.35, 0.055, 0.36, null, 280);
    sine(82.41, 0.04, 1.30, 0.036, 0.38, null, 340);
    sine(110.0, 0.10, 1.25, 0.028, 0.40, null, 460);
    sine(164.81, 0.16, 1.15, 0.018, 0.42, null, 620);
  } else if (tier === 'nav' || tier === 'switch') {
    glassTap(680, 0.022);
    sine(164.81, 0.0, 0.036, 0.024, 0.005, 110.0, 520);
  } else if (tier === 'plus') {
    glassTap(780, 0.024);
    sine(196.0, 0.0, 0.032, 0.026, 0.004, 220.0, 620);
  } else if (tier === 'minus') {
    glassTap(540, 0.020);
    sine(146.83, 0.0, 0.032, 0.024, 0.004, 123.47, 480);
  } else if (tier === 'goal' || tier === 'success' || tier === 'save') {
    sine(220.0, 0.0, 0.62, 0.036, 0.03, null, 820);
    sine(329.63, 0.05, 0.72, 0.024, 0.04, null, 920);
  } else if (tier === 'rank' || tier === 'rankup') {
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
  revoFeedback('nav');
}

function syncRevoPrefUI() {
  const sfxBtn = document.getElementById('swRevoSfx');
  const hapBtn = document.getElementById('swRevoHaptic');
  const covBtn = document.getElementById('swRevoCover');
  if (sfxBtn) sfxBtn.classList.toggle('on', REVO_PREFS.sfx);
  if (hapBtn) hapBtn.classList.toggle('on', REVO_PREFS.haptic);
  if (covBtn) covBtn.classList.toggle('on', REVO_PREFS.cover);
}

/* ===== Signature Cover Page -> Smooth Boot Loader ===== */
function _revoFinishBootLoader() {
  if (_revoBootState.done) return;
  _revoBootState.done = true;
  const loader = document.getElementById('revoBootLoader');
  const fill = document.getElementById('revoBootFill');
  if (fill) fill.style.width = '100%';
  setTimeout(() => {
    if (loader) loader.classList.remove('active');
    document.body.classList.remove('revo-booting');
  }, 360);
}

function _revoShowBootLoader() {
  const loader = document.getElementById('revoBootLoader');
  const fill = document.getElementById('revoBootFill');
  if (!loader) { _revoBootState.done = true; document.body.classList.remove('revo-booting'); return; }
  _revoBootState.loaderShown = true;
  loader.classList.add('active');
  if (fill) {
    fill.style.transition = 'none';
    fill.style.width = '14%';
    void fill.offsetWidth;
    fill.style.transition = 'width 0.65s cubic-bezier(0.22, 1, 0.36, 1)';
    fill.style.width = _revoBootState.dataReady ? '100%' : '76%';
  }
  if (_revoBootState.dataReady) {
    setTimeout(_revoFinishBootLoader, 560);
  }
  setTimeout(() => { if (!_revoBootState.done) _revoFinishBootLoader(); }, 6000);
}

function revoEnterApp() {
  if (_revoBootState.entered) return;
  _revoBootState.entered = true;
  revoFeedback('awaken');

  const cover = document.getElementById('revoCover');
  if (cover) {
    cover.classList.add('expanding');
    setTimeout(() => {
      cover.classList.add('hidden');
      _revoShowBootLoader();
    }, 480);
  } else {
    _revoShowBootLoader();
  }
}

function revoNotifyDataReady() {
  _revoBootState.dataReady = true;
  if (_revoBootState.loaderShown && !_revoBootState.done) {
    setTimeout(_revoFinishBootLoader, 200);
  }
}

/* ===== 4-Tab Navigation + Overview-Only Top Identity Dock ===== */
function revoUpdateTopDockVisibility(panelId) {
  _revoActiveMainTab = panelId || _revoActiveMainTab || 'overview';
  const isOverview = _revoActiveMainTab === 'overview';
  const isDaily = _revoActiveMainTab === 'daily';
  document.body.classList.toggle('tab-is-overview', isOverview);
  document.body.classList.toggle('tab-is-daily', isDaily);
  const dock = document.getElementById('v7TopDock');
  if (dock) {
    dock.hidden = !isOverview;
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

/* ===== Clean Single-Row Steppers & Real-Time Transparent XP Sync ===== */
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
    setTimeout(() => row.classList.remove('flash'), 450);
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
    german_min: st.german_min || 10,
    sleep_min: st.sleep_min || 7,
    sleep_max: st.sleep_max || 9
  };
}

function revoSyncStepperUI() {
  const t = revoGetTargets();
  const xpInfo = (typeof window.computeFormDailyXpDetail === 'function')
    ? window.computeFormDailyXpDetail()
    : { baseXp: 0, finalXp: 0, rankMult: 1, savedXp: 0, deltaFromSaved: 0, nextLv: 2, xpToNext: 0, habitXp: {} };
  const hx = xpInfo.habitXp || {};

  const rows = [
    { id: 'd_water', row: 'rs-water', val: 'rv-water', xpEl: 'rxp-water', goal: t.water, unit: 'L', dec: 2, xpKey: 'water' },
    { id: 'd_deep_work', row: 'rs-dw', val: 'rv-dw', xpEl: 'rxp-dw', goal: t.deep_work, unit: 'hr', dec: 2, xpKey: 'deep_work' },
    { id: 'd_read', row: 'rs-read', val: 'rv-read', xpEl: 'rxp-read', goal: 1.0, unit: 'hr', dec: 2, xpKey: 'read' },
    { id: 'd_sport', row: 'rs-sport', val: 'rv-sport', xpEl: 'rxp-sport', goal: t.activity, unit: 'hr', dec: 2, xpKey: 'sport' },
    { id: 'd_meditation', row: 'rs-med', val: 'rv-med', xpEl: 'rxp-med', goal: t.meditation_min, unit: 'm', dec: 0, xpKey: 'meditation' },
    { id: 'd_german', row: 'rs-de', val: 'rv-de', xpEl: 'rxp-de', goal: t.german_min, unit: 'm', dec: 0, xpKey: 'german' }
  ];

  rows.forEach(r => {
    const v = _revoNum(r.id);
    const met = v >= r.goal;
    const rowEl = document.getElementById(r.row);
    const valEl = document.getElementById(r.val);
    const xpBadge = document.getElementById(r.xpEl);
    const itemXp = hx[r.xpKey] || { earned: 0, max: 0, status: 'miss' };
    if (valEl) {
      const disp = r.dec > 0 ? Number(v.toFixed(r.dec)) : Math.round(v);
      valEl.innerHTML = `<strong>${disp}</strong> / ${r.goal}${r.unit}`;
    }
    if (xpBadge) {
      if (itemXp.max > 0) {
        const xpNum = itemXp.earned > 0 ? itemXp.earned : itemXp.max;
        xpBadge.textContent = `+${xpNum} XP`;
        xpBadge.className = 'revo-xp-pill' + (itemXp.status === 'hit' ? ' hit' : (itemXp.status === 'part' ? ' part' : ''));
        xpBadge.hidden = false;
      } else {
        xpBadge.hidden = true;
      }
    }
    if (rowEl) {
      rowEl.classList.toggle('met', met);
      const gBtn = rowEl.querySelector('.revo-goal-btn');
      if (gBtn) gBtn.textContent = met ? '已達標' : '達標';
    }
  });

  const bf = _revoNum('d_breakfast'), ln = _revoNum('d_lunch'), dn = _revoNum('d_dinner'), sk = _revoNum('d_shake');
  const pTot = Math.round(bf + ln + dn + sk);
  const pSum = document.getElementById('revoProtSummary');
  if (pSum) {
    pSum.textContent = `${pTot} / ${t.protein}g`;
    pSum.classList.toggle('ok', pTot >= t.protein);
  }
  const pXpBadge = document.getElementById('rxp-protein');
  if (pXpBadge) {
    const pXp = hx.protein || { earned: 0, max: 35, status: 'miss' };
    const pNum = pXp.earned > 0 ? pXp.earned : pXp.max;
    pXpBadge.textContent = `+${pNum} XP`;
    pXpBadge.className = 'revo-xp-pill' + (pXp.status === 'hit' ? ' hit' : '');
  }
  const mealMap = [
    ['d_breakfast', '早餐', Math.round(bf)],
    ['d_lunch', '午餐', Math.round(ln)],
    ['d_dinner', '晚餐', Math.round(dn)],
    ['d_shake', '蛋白粉', Math.round(sk)]
  ];
  document.querySelectorAll('.meal-chip').forEach((chip, idx) => {
    const m = mealMap[idx];
    if (m) {
      chip.classList.toggle('has-val', m[2] > 0);
      chip.innerHTML = `<span class="meal-chip-name">${m[1]}</span><span class="meal-chip-val">${m[2]}g</span>`;
    }
  });

  const insXpEl = document.getElementById('v8InsightXpHint');
  if (insXpEl) {
    const iXp = hx.insight || { earned: 0, max: 25, status: 'miss' };
    insXpEl.textContent = iXp.earned > 0 ? `+${iXp.earned} XP` : `+${iXp.max} XP`;
    insXpEl.className = 'revo-xp-pill' + (iXp.earned > 0 ? ' hit' : '');
  }

  const saveMeta = document.getElementById('revoSaveMeta');
  if (saveMeta) {
    saveMeta.textContent = xpInfo.xpToNext > 0 ? `距 Lv.${xpInfo.nextLv} 差 ${xpInfo.xpToNext} XP` : '';
  }

  const label = `儲存今日記錄 · +${xpInfo.finalXp} XP`;
  if (_revoSaveState === 'idle') {
    const dockBtn = document.getElementById('revoSaveBtn');
    if (dockBtn && !dockBtn.disabled) dockBtn.textContent = label;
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
  const btn = document.getElementById('revoSaveBtn');
  if (btn) {
    btn.classList.remove('is-loading', 'is-success', 'is-offline', 'is-error');
    if (_revoSaveState === 'loading') {
      btn.disabled = true;
      btn.classList.add('is-loading');
      btn.innerHTML = '<span class="revo-spin"></span>正在同步...';
    } else if (_revoSaveState === 'success') {
      btn.disabled = true;
      btn.classList.add('is-success');
      btn.textContent = detail ? `已同步 · ${detail}` : '已同步';
    } else if (_revoSaveState === 'offline') {
      btn.disabled = true;
      btn.classList.add('is-offline');
      btn.textContent = detail ? `已離線保存 · ${detail}` : '已離線保存';
    } else if (_revoSaveState === 'error') {
      btn.disabled = true;
      btn.classList.add('is-error');
      btn.textContent = detail || '同步失敗，請重試';
    } else {
      btn.disabled = false;
    }
  }

  if (_revoSaveState === 'success') {
    _revoSaveResetTimer = setTimeout(() => {
      revoSetSaveBtnState('idle');
      revoSyncStepperUI();
    }, 1600);
  } else if (_revoSaveState === 'offline' || _revoSaveState === 'error') {
    _revoSaveResetTimer = setTimeout(() => {
      revoSetSaveBtnState('idle');
      revoSyncStepperUI();
    }, 2000);
  } else if (_revoSaveState === 'idle') {
    revoSyncStepperUI();
  }
}

function revoTriggerDailySave() {
  if (_revoSaveState === 'loading') return;
  revoFeedback('nav');
  const form = document.getElementById('dailyForm');
  if (form && typeof form.requestSubmit === 'function') {
    form.requestSubmit();
  }
}

/* ===== Non-Blocking Save Toast + Real Level-Up / Rank Evolution Modal Only ===== */
const _REVO_ROLE_KEYS = ['ceo', 'body', 'intellect', 'spiritual'];
const _REVO_ROLE_LABELS = {
  ceo: '全人',
  body: '體',
  intellect: '智',
  spiritual: '心'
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
      snap[k] = { rank: cur[k].rank, level: cur[k].level, xp: cur[k].xp, title: cur[k].title };
    });
    return snap;
  } catch (e) {
    return null;
  }
}

function revoShowSaveResult(prevSnap, newData, isOffline) {
  let xpGain = 0;
  let evolvedRole = null;
  let leveledUpRole = null;
  let gapText = '';

  try {
    const cur = _revoReadAllProgress(newData);
    if (cur) {
      const ceo = cur.ceo || Object.values(cur)[0];
      if (prevSnap && ceo) {
        const prevCeo = prevSnap.ceo;
        if (prevCeo && typeof ceo.xp === 'number') {
          xpGain = Math.round(ceo.xp - prevCeo.xp);
        }
        _REVO_ROLE_KEYS.forEach(k => {
          if (!cur[k] || !prevSnap[k]) return;
          if (!evolvedRole && cur[k].rank > prevSnap[k].rank) {
            evolvedRole = { roleKey: k, fromRank: prevSnap[k].rank, toRank: cur[k].rank, title: cur[k].title || '' };
          }
          if (!leveledUpRole && cur[k].level > prevSnap[k].level) {
            leveledUpRole = { roleKey: k, from: prevSnap[k].level, to: cur[k].level, title: cur[k].title || '' };
          }
        });
      }
      if (!isOffline && ceo && typeof ceo.xpToNext === 'number' && ceo.xpToNext > 0) {
        gapText = ` · 距 Lv.${(ceo.level || 1) + 1} 差 ${Math.round(ceo.xpToNext)} XP`;
      }
    }
  } catch (e) {}

  revoFeedback('save');

  const xpTxt = xpGain > 0 ? ` +${xpGain} XP` : (xpGain < 0 ? ` ${xpGain} XP` : '');
  const msg = isOffline
    ? `已離線保存${xpTxt}（恢復連線自動同步）`
    : `已同步${xpTxt}${gapText}`;
  if (typeof showToast === 'function') showToast(msg);

  if (evolvedRole) {
    setTimeout(() => revoShowEvolution(evolvedRole.roleKey, evolvedRole.fromRank, evolvedRole.toRank, evolvedRole.title), 320);
  } else if (leveledUpRole) {
    setTimeout(() => revoShowRankUp(leveledUpRole.from, leveledUpRole.to, leveledUpRole.title), 320);
  }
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
  if (ttl) ttl.textContent = newTitle ? newTitle : '階段突破 · 持續進化';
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
