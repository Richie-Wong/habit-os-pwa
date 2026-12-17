// R.EVO PWA — Offline Cache, Pending Sync Queue & Token-Protected Apps Script API Client
const LS_API_URL = 'habit_os_pwa_api_url_v1';
const LS_API_KEY = 'habit_os_pwa_api_key_v1';
const LS_CACHE   = 'habit_os_dashboard_cache_v1';
const LS_QUEUE   = 'habit_os_sync_queue_v1';
let IS_FLUSHING_QUEUE = false;

function getApiCreds() {
  return {
    url: (localStorage.getItem(LS_API_URL) || '').trim(),
    key: (localStorage.getItem(LS_API_KEY) || '').trim()
  };
}

function loadCachedDashboard() {
  try {
    const raw = localStorage.getItem(LS_CACHE);
    return raw ? JSON.parse(raw) : null;
  } catch (e) { return null; }
}

function saveCachedDashboard(data) {
  try { localStorage.setItem(LS_CACHE, JSON.stringify(data)); } catch (e) {}
}

function getSyncQueue() {
  try {
    const raw = localStorage.getItem(LS_QUEUE);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch (e) { return []; }
}

const LS_DRAFT_PREFIX = 'revo_daily_draft_v1_';

function saveDailyDraft(dateStr, draftObj) {
  if (!dateStr || !draftObj) return;
  try { localStorage.setItem(LS_DRAFT_PREFIX + dateStr, JSON.stringify(draftObj)); } catch (e) {}
}

function loadDailyDraft(dateStr) {
  if (!dateStr) return null;
  try {
    const raw = localStorage.getItem(LS_DRAFT_PREFIX + dateStr);
    return raw ? JSON.parse(raw) : null;
  } catch (e) { return null; }
}

function clearDailyDraft(dateStr) {
  if (!dateStr) return;
  try { localStorage.removeItem(LS_DRAFT_PREFIX + dateStr); } catch (e) {}
}

function setSyncQueue(arr) {
  try {
    if (!arr || !arr.length) localStorage.removeItem(LS_QUEUE);
    else localStorage.setItem(LS_QUEUE, JSON.stringify(arr));
  } catch (e) {}
  updateQueueBadgeUI();
}

function dequeueDailyByDate(dateStr) {
  if (!dateStr) return;
  const q = getSyncQueue().filter(x => !(x.type === 'daily' && x.entry && x.entry.date === dateStr));
  setSyncQueue(q);
}

function mergeDailyEntryIntoData(data, entry) {
  if (!data || !entry || !entry.date) return;
  const logs = data.daily_logs || [];
  let row = logs.find(r => r.date === entry.date);
  if (!row) {
    row = { date: entry.date };
    logs.push(row);
    logs.sort((a, b) => a.date.localeCompare(b.date));
  }
  const fields = ['water','breakfast','lunch','dinner','shake','read_hr','deep_work_hr','meditation_min','sport_hr','bed','wake','german','category','remarks','insight'];
  fields.forEach(fld => {
    if (entry[fld] !== null && entry[fld] !== undefined && entry[fld] !== '') row[fld] = entry[fld];
  });
  const prot = (Number(row.breakfast) || 0) + (Number(row.lunch) || 0) + (Number(row.dinner) || 0) + (Number(row.shake) || 0);
  if (prot > 0) row.protein = Math.round(prot);
  if (typeof calcSleepHrs === 'function') {
    const sl = calcSleepHrs(row.bed, row.wake);
    if (sl !== null) row.sleep = sl;
  }
  data.daily_logs = logs;
}

function applyPendingQueueToState(data) {
  if (!data) return data;
  const q = getSyncQueue();
  if (!q.length) return data;
  q.forEach(item => {
    if (item.type === 'daily' && item.entry) {
      mergeDailyEntryIntoData(data, item.entry);
    } else if (item.type === 'inbody' && item.entry) {
      data.inbody_logs = data.inbody_logs || [];
      if (!data.inbody_logs.some(x => x.date === item.entry.date && x.weight === item.entry.weight)) {
        data.inbody_logs.push(item.entry);
      }
    }
  });
  return data;
}

function updateQueueBadgeUI() {
  const q = getSyncQueue();
  const badge = document.getElementById('queueBadge');
  if (badge) {
    if (q.length > 0) {
      badge.style.display = 'inline-block';
      badge.textContent = '待同步 ' + q.length;
    } else {
      badge.style.display = 'none';
    }
  }
  const cntEl = document.getElementById('pwaQueueCnt');
  if (cntEl) cntEl.textContent = String(q.length);
  const netEl = document.getElementById('pwaNetState');
  if (netEl) netEl.textContent = navigator.onLine ? '線上（Wi-Fi / 流動數據）' : '離線模式（本機暫存）';
}

function enqueueOp(op) {
  const q = getSyncQueue();
  if (op.type === 'daily' && op.entry && op.entry.date) {
    const idx = q.findIndex(x => x.type === 'daily' && x.entry && x.entry.date === op.entry.date);
    if (idx >= 0) {
      const merged = Object.assign({}, q[idx].entry);
      Object.keys(op.entry).forEach(k => {
        if (op.entry[k] !== null && op.entry[k] !== undefined && op.entry[k] !== '') merged[k] = op.entry[k];
      });
      q[idx] = { type: 'daily', entry: merged, queued_at: new Date().toISOString() };
    } else {
      q.push({ type: 'daily', entry: op.entry, queued_at: new Date().toISOString() });
    }
  } else if (op.type === 'config') {
    const idx = q.findIndex(x => x.type === 'config');
    if (idx >= 0) q[idx] = { type: 'config', config: op.config, queued_at: new Date().toISOString() };
    else q.push({ type: 'config', config: op.config, queued_at: new Date().toISOString() });
  } else {
    q.push(Object.assign({}, op, { queued_at: new Date().toISOString() }));
  }
  setSyncQueue(q);
}

function applyOptimisticDaily(entry, skipRender) {
  if (!entry || !entry.date) return;
  if (!STATE) STATE = loadCachedDashboard() || { daily_logs: [], inbody_logs: [], gym_months: [], targets: {}, system_config: {} };
  mergeDailyEntryIntoData(STATE, entry);
  saveCachedDashboard(STATE);
  if (!skipRender) renderAll(STATE);
}

function applyOptimisticInBody(entry) {
  if (!STATE || !entry) return;
  STATE.inbody_logs = STATE.inbody_logs || [];
  STATE.inbody_logs.push({
    date: entry.date, weight: entry.weight, smm: entry.smm,
    bfm: entry.bfm, pbf: entry.pbf, vf: entry.vf, note: entry.note || ''
  });
  saveCachedDashboard(STATE);
  renderAll(STATE);
}

async function _revoFetchJson(url, opts, timeoutMs) {
  const ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs || 8500) : null;
  try {
    const res = await fetch(url, Object.assign({}, opts, ctrl ? { signal: ctrl.signal } : {}));
    const txt = await res.text();
    let json = null;
    try { json = JSON.parse(txt); } catch (e) { throw new Error('伺服器回應格式異常（可能網絡受限）'); }
    return json;
  } catch (err) {
    if (err && err.name === 'AbortError') throw new Error('連線超時（已切換離線保護）');
    throw err;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function apiGet(action, extraParams) {
  const creds = getApiCreds();
  if (!creds.url || !creds.key) throw new Error('尚未設定 API 連線');
  const u = new URL(creds.url);
  u.searchParams.set('api', action);
  u.searchParams.set('key', creds.key);
  if (extraParams) {
    Object.entries(extraParams).forEach(([k, v]) => u.searchParams.set(k, String(v)));
  }
  const json = await _revoFetchJson(u.toString(), { method: 'GET', redirect: 'follow' }, 8500);
  if (!json || !json.ok) throw new Error((json && json.error) || 'API 回應異常');
  return json;
}

async function apiPost(action, payloadObj) {
  const creds = getApiCreds();
  if (!creds.url || !creds.key) throw new Error('尚未設定 API 連線');
  const body = Object.assign({ action, key: creds.key }, payloadObj || {});
  const json = await _revoFetchJson(creds.url, {
    method: 'POST',
    redirect: 'follow',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(body)
  }, 8500);
  if (!json || !json.ok) throw new Error((json && json.error) || '寫入失敗');
  return json;
}

async function flushSyncQueue(showFeedback) {
  const q = getSyncQueue();
  if (!q.length) {
    if (showFeedback) showToast('暫存佇列已清空，無待同步項目');
    return false;
  }
  if (!navigator.onLine) {
    if (showFeedback) showToast('目前處於離線狀態，恢復連線後將自動上傳');
    return false;
  }
  if (IS_FLUSHING_QUEUE) return false;
  IS_FLUSHING_QUEUE = true;
  if (typeof setSyncStatus === 'function') setSyncStatus('同步離線紀錄中...');
  try {
    const dailyItems = q.filter(x => x.type === 'daily').map(x => x.entry);
    const inbodyItems = q.filter(x => x.type === 'inbody').map(x => x.entry);
    const cfgItem = q.find(x => x.type === 'config');
    let latestData = null;

    if (dailyItems.length) {
      const r = await apiPost('saveDailyBatch', { entries: dailyItems });
      if (r.data) latestData = r.data;
    }
    for (const ib of inbodyItems) {
      const r = await apiPost('saveInBody', { entry: ib });
      if (r.data) latestData = r.data;
    }
    if (cfgItem) {
      await apiPost('saveConfig', { config: cfgItem.config });
    }

    const totalSynced = q.length;
    setSyncQueue([]);
    if (latestData) {
      saveCachedDashboard(latestData);
      renderAll(latestData);
    }
    showToast('已自動同步 ' + totalSynced + ' 筆離線紀錄');
    return true;
  } catch (err) {
    if (showFeedback) showToast('暫未能上傳：' + esc(err.message || err));
    return false;
  } finally {
    IS_FLUSHING_QUEUE = false;
    updateQueueBadgeUI();
  }
}

function syncConfigBackground(cfg) {
  if (STATE) {
    STATE.system_config = cfg;
    saveCachedDashboard(STATE);
  }
  if (!navigator.onLine) {
    enqueueOp({ type: 'config', config: cfg });
    return;
  }
  apiPost('saveConfig', { config: cfg }).catch(() => {
    enqueueOp({ type: 'config', config: cfg });
  });
}

async function saveConnectionSetup(e) {
  e.preventDefault();
  const url = document.getElementById('setup_url').value.trim();
  const key = document.getElementById('setup_key').value.trim();
  const btn = document.getElementById('setupBtn');
  const st = document.getElementById('setupStatus');
  btn.disabled = true; st.textContent = '驗證連線中...'; st.className = 'status-msg';
  localStorage.setItem(LS_API_URL, url);
  localStorage.setItem(LS_API_KEY, key);
  try {
    await apiGet('ping');
    st.textContent = '連線成功，正在載入數據...'; st.className = 'status-msg ok';
    document.getElementById('setupScreen').style.display = 'none';
    await loadData(true);
  } catch (err) {
    localStorage.removeItem(LS_API_KEY);
    st.textContent = '連線失敗：' + (err.message || err); st.className = 'status-msg bad';
  } finally {
    btn.disabled = false;
  }
}

async function updateConnectionFromSettings() {
  const url = document.getElementById('pwa_cfg_url').value.trim();
  const key = document.getElementById('pwa_cfg_key').value.trim();
  const st = document.getElementById('pwaConnStatus');
  if (!url || !key) { st.textContent = '請填寫網址與 API Key'; st.className = 'status-msg bad'; return; }
  st.textContent = '測試連線中...'; st.className = 'status-msg';
  localStorage.setItem(LS_API_URL, url);
  localStorage.setItem(LS_API_KEY, key);
  try {
    const res = await apiGet('ping');
    st.textContent = '連線成功（伺服器時間 ' + res.server_time + '）'; st.className = 'status-msg ok';
    loadData(true);
  } catch (err) {
    st.textContent = '連線失敗：' + (err.message || err); st.className = 'status-msg bad';
  }
}

async function clearLocalPwaCache() {
  localStorage.removeItem(LS_CACHE);
  if ('caches' in window) {
    try {
      const keys = await caches.keys();
      await Promise.all(keys.map(k => caches.delete(k)));
    } catch (e) {}
  }
  if ('serviceWorker' in navigator) {
    try {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map(r => r.update()));
    } catch (e) {}
  }
  showToast('已清除本機與介面快取，正在重新載入...');
  if (navigator.onLine) setTimeout(() => location.reload(), 350);
}

function populatePwaSettingsFields() {
  const creds = getApiCreds();
  const uEl = document.getElementById('pwa_cfg_url');
  const kEl = document.getElementById('pwa_cfg_key');
  if (uEl) uEl.value = creds.url;
  if (kEl) kEl.value = creds.key;
  updateQueueBadgeUI();
}

window.addEventListener('online', () => {
  updateQueueBadgeUI();
  showToast('已恢復連線，正在同步離線紀錄...');
  flushSyncQueue(false).then(didFlush => { if (!didFlush) loadData(false); });
});
window.addEventListener('offline', () => {
  updateQueueBadgeUI();
  if (typeof setSyncStatus === 'function') setSyncStatus('離線模式（本機快取）');
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && navigator.onLine) {
    flushSyncQueue(false);
  }
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => {});
  });
}
