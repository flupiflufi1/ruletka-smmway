
const tg = window.Telegram?.WebApp;
tg?.ready();
tg?.expand();

const els = {
  appTitle: document.getElementById('appTitle'),
  tgBadge: document.getElementById('tgBadge'),
  authCard: document.getElementById('authCard'),
  gameCard: document.getElementById('gameCard'),
  resultCard: document.getElementById('resultCard'),
  siteLogin: document.getElementById('siteLogin'),
  checkBtn: document.getElementById('checkBtn'),
  spinBtn: document.getElementById('spinBtn'),
  upgradeBtn: document.getElementById('upgradeBtn'),
  claimBtn: document.getElementById('claimBtn'),
  statusBox: document.getElementById('statusBox'),
  loginBadge: document.getElementById('loginBadge'),
  resultAmount: document.getElementById('resultAmount'),
  resultText: document.getElementById('resultText'),
  resultMode: document.getElementById('resultMode'),
  wheelCanvas: document.getElementById('wheelCanvas'),
  prizesList: document.getElementById('prizesList'),
  recentWins: document.getElementById('recentWins'),
  cooldownView: document.getElementById('cooldownView'),
  upgradeChanceView: document.getElementById('upgradeChanceView'),
  upgradeStage: document.getElementById('upgradeStage'),
  upgradeWheel: document.getElementById('upgradeWheel'),
  upgradeRotor: document.getElementById('upgradeRotor'),
  upgradeWinLabel: document.getElementById('upgradeWinLabel'),
  upgradeLoseLabel: document.getElementById('upgradeLoseLabel'),
  prizeCountBadge: document.getElementById('prizeCountBadge'),
};

const state = {
  siteLogin: localStorage.getItem('siteLogin') || '',
  isAuthorized: false,
  spinId: '',
  currentPrize: 0,
  prizes: [],
  sectors: [],
  isBusy: false,
  wheelAngle: -Math.PI,
  selectedAmount: null,
  upgradeRotation: 0,
  upgradeChancePercent: 50,
};

const wheelColors = ['#7b5cff', '#4d67ff', '#37c7ff', '#9b68ff'];

function getHeaders() {
  const headers = { 'Content-Type': 'application/json' };
  if (tg?.initData) headers['X-Telegram-Init-Data'] = tg.initData;
  else headers['X-Telegram-User'] = JSON.stringify({ id: 1, username: 'dev' });
  return headers;
}

async function api(url, options = {}) {
  const response = await fetch(url, {
    method: options.method || 'GET',
    headers: { ...getHeaders(), ...(options.headers || {}) },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.detail || data.message || 'Ошибка запроса');
  return data;
}

function setStatus(text, type = 'neutral') {
  els.statusBox.textContent = text;
  els.statusBox.className = `status ${type}`;
}

function setLoading(button, isLoading, loadingText = 'Загрузка...') {
  if (!button) return;
  button.classList.toggle('loading', isLoading);
  if (isLoading) {
    button.dataset.originalText = button.textContent;
    button.textContent = loadingText;
    button.disabled = true;
  } else {
    button.textContent = button.dataset.originalText || button.textContent;
  }
}

function setBusy(flag) {
  state.isBusy = flag;
  if (flag) {
    els.checkBtn.disabled = true;
    els.spinBtn.disabled = true;
    els.upgradeBtn.disabled = true;
    els.claimBtn.disabled = true;
    return;
  }
  els.checkBtn.disabled = false;
  els.spinBtn.disabled = !state.isAuthorized || Boolean(state.spinId);
  els.upgradeBtn.disabled = !Boolean(state.spinId);
  els.claimBtn.disabled = !Boolean(state.currentPrize);
}

function formatDate(value) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value || '';
  return d.toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

function normalizeAngleRad(value) {
  const full = Math.PI * 2;
  return ((value % full) + full) % full;
}

function placeUpgradeLabels() {
  const rotationRad = (state.upgradeRotation - 90) * (Math.PI / 180);
  const radiusPercent = 35;
  const winX = 50 + Math.cos(rotationRad) * radiusPercent;
  const winY = 50 + Math.sin(rotationRad) * radiusPercent;
  const loseX = 50 + Math.cos(rotationRad + Math.PI) * radiusPercent;
  const loseY = 50 + Math.sin(rotationRad + Math.PI) * radiusPercent;
  els.upgradeWinLabel.style.left = `${winX.toFixed(2)}%`;
  els.upgradeWinLabel.style.top = `${winY.toFixed(2)}%`;
  els.upgradeLoseLabel.style.left = `${loseX.toFixed(2)}%`;
  els.upgradeLoseLabel.style.top = `${loseY.toFixed(2)}%`;
  els.upgradeWinLabel.style.transform = 'translate(-50%, -50%)';
  els.upgradeLoseLabel.style.transform = 'translate(-50%, -50%)';
}

function applyUpgradeRotation(rotation) {
  state.upgradeRotation = rotation;
  els.upgradeRotor.style.transform = `translateZ(0) rotate(${rotation}deg)`;
  placeUpgradeLabels();
}

function animateProgress({ duration, onUpdate }) {
  return new Promise((resolve) => {
    const startedAt = performance.now();
    function frame(now) {
      const progress = Math.min(1, (now - startedAt) / duration);
      const eased = 1 - Math.pow(1 - progress, 4);
      onUpdate(eased);
      if (progress < 1) requestAnimationFrame(frame);
      else resolve();
    }
    requestAnimationFrame(frame);
  });
}

function setupCanvas() {
  const canvas = els.wheelCanvas;
  const rect = canvas.getBoundingClientRect();
  const size = Math.max(280, Math.round(rect.width || 320));
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(size * dpr);
  canvas.height = Math.round(size * dpr);
  canvas.style.height = `${size}px`;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, size };
}

function drawRoundedLabel(ctx, x, y, text, opts = {}) {
  const fontSize = opts.fontSize || 18;
  const padX = opts.padX || 14;
  const padY = opts.padY || 8;
  const radius = opts.radius || 14;
  ctx.font = `900 ${fontSize}px Inter, Segoe UI, Arial`;
  ctx.imageSmoothingEnabled = true;
  const textWidth = ctx.measureText(text).width;
  const w = textWidth + padX * 2;
  const h = fontSize + padY * 2;
  const px = x - w / 2;
  const py = y - h / 2;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(px, py, w, h, radius);
  ctx.fillStyle = opts.bg || 'rgba(12,18,40,0.82)';
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = 18;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.lineWidth = 1;
  ctx.strokeStyle = opts.stroke || 'rgba(255,255,255,0.08)';
  ctx.stroke();
  ctx.strokeStyle = 'rgba(8,12,28,0.95)';
  ctx.lineWidth = Math.max(2, fontSize * 0.12);
  ctx.lineJoin = 'round';
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeText(text, x, y + 1);
  ctx.fillText(text, x, y + 1);
  ctx.restore();
}

function drawWheel(angle = state.wheelAngle) {
  const { ctx, size } = setupCanvas();
  const cx = size / 2;
  const cy = size / 2;
  const R = size / 2 - 8;
  ctx.clearRect(0, 0, size, size);

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, R + 4, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(10,16,38,0.65)';
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = 18;
  ctx.fill();
  ctx.restore();

  state.sectors.forEach((sector) => {
    const start = angle + sector.start;
    const end = start + sector.sweep;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, R, start, end);
    ctx.closePath();
    ctx.fillStyle = sector.color;
    ctx.fill();
  });

  state.sectors.forEach((sector) => {
    const dividerAngle = angle + sector.start;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(dividerAngle) * R, cy + Math.sin(dividerAngle) * R);
    ctx.strokeStyle = 'rgba(255,255,255,0.1)';
    ctx.lineWidth = Math.max(1.5, size * 0.006);
    ctx.stroke();
  });

  state.sectors.forEach((sector) => {
    const mid = angle + sector.center;
    const isTiny = sector.sweep <= (Math.PI * 2 * 0.08);
    const labelRadius = isTiny ? R * 0.62 : R * 0.58;
    const x = cx + Math.cos(mid) * labelRadius;
    const y = cy + Math.sin(mid) * labelRadius;
    drawRoundedLabel(ctx, x, y, sector.label, {
      fontSize: isTiny ? Math.max(12, size * 0.035) : Math.max(13, size * 0.042),
      padX: isTiny ? 10 : 12,
      padY: isTiny ? 6 : 7,
      radius: 999,
      bg: sector.amount === state.selectedAmount ? 'rgba(26,32,68,0.95)' : 'rgba(15,20,45,0.78)'
    });
  });

  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.lineWidth = Math.max(5, size * 0.018);
  ctx.strokeStyle = 'rgba(139,160,255,0.28)';
  ctx.stroke();

  const centerR = size * 0.14;
  const grad = ctx.createRadialGradient(cx, cy, centerR * 0.3, cx, cy, centerR);
  grad.addColorStop(0, '#303b78');
  grad.addColorStop(1, '#141b36');
  ctx.beginPath();
  ctx.arc(cx, cy, centerR, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(255,255,255,0.10)';
  ctx.stroke();

  ctx.font = `${Math.round(size * 0.09)}px Segoe UI Emoji, Apple Color Emoji, Noto Color Emoji, sans-serif`;
  ctx.imageSmoothingEnabled = true;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('🎰', cx, cy + 1);
}

function buildWheel(prizes) {
  state.prizes = prizes || [];
  if (!state.prizes.length) return;
  const totalChance = state.prizes.reduce((sum, prize) => sum + Number(prize.chance_percent || 0), 0) || state.prizes.length;
  let cursor = 0;
  state.sectors = state.prizes.map((prize, index) => {
    const chance = Number(prize.chance_percent || 0);
    const sweep = (chance / totalChance) * Math.PI * 2;
    const sector = {
      ...prize,
      start: cursor,
      center: cursor + sweep / 2,
      sweep,
      amount: Number(prize.amount),
      color: wheelColors[index % wheelColors.length],
    };
    cursor += sweep;
    return sector;
  });
  drawWheel(state.wheelAngle);
  els.prizeCountBadge.textContent = `${state.prizes.length} приза`;
}

function renderPrizes(prizes) {
  els.prizesList.innerHTML = '';
  prizes.forEach((prize) => {
    const item = document.createElement('div');
    item.className = 'prize-item';
    item.dataset.amount = String(prize.amount);
    item.innerHTML = `
      <div class="prize-left">
        <strong>${prize.label}</strong>
        <span class="prize-note">Денежный приз</span>
      </div>
      <div class="prize-right">
        <strong>${prize.chance_percent}%</strong>
        <span class="prize-note">Шанс</span>
      </div>`;
    els.prizesList.appendChild(item);
  });
}

function renderRecentWins(items) {
  els.recentWins.innerHTML = '';
  if (!items?.length) {
    els.recentWins.innerHTML = '<div class="empty-list">Пока нет завершённых выигрышей</div>';
    return;
  }
  items.forEach((item) => {
    const row = document.createElement('div');
    row.className = 'recent-item';
    const mode = item.upgraded ? (item.upgrade_success ? 'апгрейд зашёл' : 'апгрейд не зашёл') : 'забрал сразу';
    row.innerHTML = `<div class="recent-left"><strong>${item.site_login}</strong><span class="recent-meta">${mode} · ${formatDate(item.timestamp)}</span></div><strong>${item.final_prize} ₽</strong>`;
    els.recentWins.appendChild(row);
  });
}

function highlightPrize(amount) {
  state.selectedAmount = Number(amount);
  [...els.prizesList.querySelectorAll('.prize-item')].forEach((item) => {
    item.classList.toggle('active', Number(item.dataset.amount) === Number(amount));
  });
  drawWheel(state.wheelAngle);
}

function scrollIntoViewIfNeeded(element) {
  if (!element || element.classList.contains('hidden')) return;
  requestAnimationFrame(() => element.scrollIntoView({ behavior: 'smooth', block: 'start' }));
}

function showGameCard() {
  els.authCard.classList.add('hidden');
  els.gameCard.classList.remove('hidden');
  els.loginBadge.textContent = state.siteLogin || 'Авторизован';
  scrollIntoViewIfNeeded(els.gameCard);
}

function showAuthCard() {
  els.authCard.classList.remove('hidden');
  els.gameCard.classList.add('hidden');
}

function showResultCard(amount, text, mode, canUpgrade, canClaim) {
  state.currentPrize = Number(amount) || 0;
  els.resultCard.classList.remove('hidden');
  els.resultAmount.textContent = `${state.currentPrize} ₽`;
  els.resultText.textContent = text;
  els.resultMode.textContent = mode;
  els.upgradeStage.classList.toggle('hidden', !canUpgrade);
  els.upgradeBtn.classList.toggle('hidden', !canUpgrade);
  els.claimBtn.classList.toggle('hidden', !canClaim);
  scrollIntoViewIfNeeded(els.resultCard);
}

function findSectorByAmount(amount) {
  return state.sectors.find((sector) => Number(sector.amount) === Number(amount));
}

function animateMainWheel(prizeAmount) {
  const sector = findSectorByAmount(prizeAmount);
  if (!sector) return Promise.resolve();
  const winnerMid = sector.center;
  const targetAngle = -Math.PI / 2 - winnerMid;
  const currentNorm = normalizeAngleRad(state.wheelAngle);
  const targetNorm = normalizeAngleRad(targetAngle);
  const diff = (targetNorm - currentNorm + Math.PI * 2) % (Math.PI * 2);
  const from = state.wheelAngle;
  const spins = (5 + Math.floor(Math.random() * 3)) * Math.PI * 2;
  const to = from + spins + diff;
  return animateProgress({
    duration: 4200,
    onUpdate(progress) {
      state.wheelAngle = from + (to - from) * progress;
      drawWheel(state.wheelAngle);
    }
  }).then(() => {
    state.wheelAngle = to;
    highlightPrize(prizeAmount);
  });
}

function animateUpgradeWheel(success) {
  const targetRotation = success ? 0 : 180;
  const from = state.upgradeRotation;
  const delta = ((targetRotation - (from % 360)) + 360) % 360;
  const to = from + 7 * 360 + delta;
  return animateProgress({
    duration: 5200,
    onUpdate(progress) {
      applyUpgradeRotation(from + (to - from) * progress);
    }
  }).then(() => applyUpgradeRotation(to));
}

async function loadConfig() {
  const data = await api('/api/config');
  document.title = data.app_title;
  els.appTitle.textContent = data.app_title;
  state.upgradeChancePercent = data.upgrade_chance_percent;
  els.upgradeChanceView.textContent = `${data.upgrade_chance_percent}%`;
  els.cooldownView.textContent = '1 спин';
  els.tgBadge.textContent = tg?.initDataUnsafe?.user?.username ? `@${tg.initDataUnsafe.user.username}` : 'Telegram';
  renderPrizes(data.prizes || []);
  buildWheel(data.prizes || []);
}

async function loadRecentWins() {
  try {
    const data = await api('/api/wins/recent');
    renderRecentWins(data.items || []);
  } catch {
    renderRecentWins([]);
  }
}

async function restoreSession() {
  try {
    const data = await api('/api/session');
    if (!data.has_active_spin) return;
    state.spinId = data.spin_id;
    state.currentPrize = data.prize_amount;
    if (data.site_login) {
      state.siteLogin = data.site_login;
      localStorage.setItem('siteLogin', state.siteLogin);
      state.isAuthorized = true;
      showGameCard();
    }
    await animateMainWheel(data.prize_amount);
    showResultCard(data.prize_amount, 'Мы восстановили твой незавершённый спин.', data.can_upgrade ? 'Активный спин' : 'Ждёт зачисления', data.can_upgrade, data.can_claim);
  } finally {
    setBusy(false);
  }
}

async function checkLogin() {
  const siteLogin = els.siteLogin.value.trim();
  if (!siteLogin) return setStatus('Введи логин сайта', 'warn');
  if (state.isBusy) return;
  setBusy(true);
  setLoading(els.checkBtn, true, 'Проверяем...');
  try {
    const data = await api('/api/auth/check', { method: 'POST', body: { site_login: siteLogin } });
    if (!data.user_allowed) {
      state.isAuthorized = false;
      setStatus(data.message, 'error');
      showAuthCard();
      return;
    }
    state.siteLogin = siteLogin;
    localStorage.setItem('siteLogin', siteLogin);
    state.isAuthorized = true;
    showGameCard();
    setStatus('Логин подтверждён. Можно крутить рулетку.', 'success');
    tg?.HapticFeedback?.notificationOccurred('success');
  } catch (error) {
    setStatus(error.message, 'error');
  } finally {
    setLoading(els.checkBtn, false);
    setBusy(false);
  }
}

async function spin() {
  if (!state.isAuthorized) return setStatus('Сначала проверь логин', 'warn');
  if (state.isBusy || state.spinId) return;
  setBusy(true);
  setLoading(els.spinBtn, true, 'Крутим...');
  try {
    const data = await api('/api/spin', { method: 'POST', body: { site_login: state.siteLogin } });
    tg?.HapticFeedback?.impactOccurred('medium');
    await animateMainWheel(data.prize_amount);
    state.spinId = data.spin_id;
    showResultCard(data.prize_amount, 'Выпал денежный приз. Можно забрать его сразу или рискнуть и отправить в апгрейд.', 'Активный спин', true, true);
    setStatus(data.message, 'success');
  } catch (error) {
    setStatus(error.message, 'error');
  } finally {
    setLoading(els.spinBtn, false);
    setBusy(false);
  }
}

async function upgrade() {
  if (!state.spinId || state.isBusy) return;
  setBusy(true);
  setLoading(els.upgradeBtn, true, 'Апгрейд...');
  try {
    const data = await api('/api/upgrade', { method: 'POST', body: { spin_id: state.spinId } });
    await animateUpgradeWheel(Boolean(data.upgrade_success));
    if (data.upgrade_success) {
      showResultCard(data.final_amount, data.message, 'Апгрейд удался', false, true);
      state.currentPrize = data.final_amount;
      tg?.HapticFeedback?.notificationOccurred('success');
    } else {
      state.spinId = '';
      showResultCard(0, data.message, 'Апгрейд не зашёл', false, false);
      state.currentPrize = 0;
      await loadRecentWins();
      tg?.HapticFeedback?.notificationOccurred('error');
    }
    setStatus(data.message, data.upgrade_success ? 'success' : 'error');
  } catch (error) {
    setStatus(error.message, 'error');
  } finally {
    setLoading(els.upgradeBtn, false);
    setBusy(false);
  }
}

async function claim() {
  if (!state.siteLogin || state.isBusy || !state.currentPrize) return;
  setBusy(true);
  setLoading(els.claimBtn, true, 'Зачисляем...');
  try {
    const data = await api('/api/claim', { method: 'POST', body: { site_login: state.siteLogin } });
    state.spinId = '';
    state.currentPrize = 0;
    showResultCard(data.final_amount, data.message, 'Зачислено', false, false);
    setStatus(data.message, 'success');
    await loadRecentWins();
    tg?.HapticFeedback?.notificationOccurred('success');
  } catch (error) {
    setStatus(error.message, 'error');
  } finally {
    setLoading(els.claimBtn, false);
    setBusy(false);
  }
}

window.addEventListener('resize', () => {
  if (state.prizes.length) drawWheel(state.wheelAngle);
  placeUpgradeLabels();
});
els.siteLogin.addEventListener('keydown', (event) => { if (event.key === 'Enter') checkLogin(); });
['checkBtn', 'spinBtn', 'upgradeBtn', 'claimBtn'].forEach((key) => {
  const btn = els[key];
  btn?.addEventListener('touchstart', () => btn.classList.add('is-touching'), { passive: true });
  ['touchend', 'touchcancel'].forEach((evt) => btn?.addEventListener(evt, () => btn.classList.remove('is-touching'), { passive: true }));
});
els.checkBtn.addEventListener('click', checkLogin);
els.spinBtn.addEventListener('click', spin);
els.upgradeBtn.addEventListener('click', upgrade);
els.claimBtn.addEventListener('click', claim);

(async function init() {
  setBusy(true);
  await loadConfig();
  await loadRecentWins();
  if (state.siteLogin) {
    els.siteLogin.value = state.siteLogin;
    state.isAuthorized = true;
    showGameCard();
    els.loginBadge.textContent = state.siteLogin;
  } else {
    showAuthCard();
  }
  drawWheel(state.wheelAngle);
  applyUpgradeRotation(0);
  await restoreSession();
  setBusy(false);
})();
