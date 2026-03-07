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
  wheel: document.getElementById('wheel'),
  wheelSegments: document.getElementById('wheelSegments'),
  wheelLabels: document.getElementById('wheelLabels'),
  prizesList: document.getElementById('prizesList'),
  recentWins: document.getElementById('recentWins'),
  cooldownView: document.getElementById('cooldownView'),
  upgradeChanceView: document.getElementById('upgradeChanceView'),
  upgradeStage: document.getElementById('upgradeStage'),
  upgradeWheel: document.getElementById('upgradeWheel'),
  prizeCountBadge: document.getElementById('prizeCountBadge'),
};

const state = {
  siteLogin: localStorage.getItem('siteLogin') || '',
  isAuthorized: false,
  spinId: '',
  currentPrize: 0,
  prizes: [],
  isBusy: false,
  wheelRotation: 0,
  upgradeRotation: 0,
  upgradeChancePercent: 50,
};

const wheelColors = ['#7c5cff', '#335dff', '#30c7ff', '#8f62ff'];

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

function setLabelUpright(label, currentWheelRotation) {
  const baseAngle = Number(label.dataset.angle || 0);
  label.style.transform = `rotate(${-(baseAngle + currentWheelRotation)}deg)`;
}

function applyWheelRotation(rotation) {
  state.wheelRotation = rotation;
  els.wheel.style.transform = `rotate(${rotation}deg)`;
  [...els.wheelLabels.querySelectorAll('.wheel-label-text')].forEach((label) => setLabelUpright(label, rotation));
}

function updateUpgradeTextsRotation() {
  const win = els.upgradeWheel.querySelector('.upgrade-side.win');
  const lose = els.upgradeWheel.querySelector('.upgrade-side.lose');
  if (win) win.style.transform = `translateY(-62px) rotate(${-state.upgradeRotation}deg)`;
  if (lose) lose.style.transform = `translateY(42px) rotate(${180 - state.upgradeRotation}deg)`;
}

function applyUpgradeRotation(rotation) {
  state.upgradeRotation = rotation;
  els.upgradeWheel.style.transform = `rotate(${rotation}deg)`;
  updateUpgradeTextsRotation();
}

function animateRotation({ from, to, duration, onUpdate }) {
  return new Promise((resolve) => {
    const startedAt = performance.now();
    function frame(now) {
      const progress = Math.min(1, (now - startedAt) / duration);
      const eased = 1 - Math.pow(1 - progress, 4);
      const value = from + (to - from) * eased;
      onUpdate(value);
      if (progress < 1) requestAnimationFrame(frame);
      else resolve();
    }
    requestAnimationFrame(frame);
  });
}

function buildWheel(prizes) {
  state.prizes = prizes || [];
  if (!state.prizes.length) return;
  const segmentSize = 360 / state.prizes.length;
  const slices = state.prizes.map((_, index) => {
    const start = (index * segmentSize).toFixed(2);
    const end = ((index + 1) * segmentSize).toFixed(2);
    return `${wheelColors[index % wheelColors.length]} ${start}deg ${end}deg`;
  });
  els.wheelSegments.style.background = `conic-gradient(from 0deg, ${slices.join(', ')})`;
  els.wheelLabels.innerHTML = '';
  const radius = window.innerWidth < 420 ? 62 : 70;
  state.prizes.forEach((prize, index) => {
    const angle = index * segmentSize + segmentSize / 2 - 90;
    const holder = document.createElement('div');
    holder.className = 'wheel-label-holder';
    holder.style.transform = `translate(-50%, -50%) rotate(${angle}deg) translateX(${radius}px)`;
    const text = document.createElement('div');
    text.className = 'wheel-label-text';
    text.dataset.angle = String(angle);
    text.textContent = prize.label;
    holder.appendChild(text);
    els.wheelLabels.appendChild(holder);
  });
  applyWheelRotation(state.wheelRotation);
  els.prizeCountBadge.textContent = `${state.prizes.length} приза`;
}

function renderPrizes(prizes) {
  els.prizesList.innerHTML = '';
  prizes.forEach((prize) => {
    const item = document.createElement('div');
    item.className = 'prize-item';
    item.dataset.amount = String(prize.amount);
    item.innerHTML = `<div class="prize-left"><strong>${prize.label}</strong><span class="prize-note">Шанс ${prize.chance_percent}%</span></div><strong>Денежный приз</strong>`;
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
  [...els.prizesList.querySelectorAll('.prize-item')].forEach((item) => {
    item.classList.toggle('active', Number(item.dataset.amount) === Number(amount));
  });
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

function amountToPrizeIndex(amount) {
  return state.prizes.findIndex((prize) => Number(prize.amount) === Number(amount));
}

function normalizeAngle(value) { return ((value % 360) + 360) % 360; }

function animateMainWheel(prizeAmount) {
  const index = amountToPrizeIndex(prizeAmount);
  if (index < 0 || !state.prizes.length) return Promise.resolve();
  const segmentSize = 360 / state.prizes.length;
  const centerAngle = index * segmentSize + segmentSize / 2;
  const targetRotationNorm = normalizeAngle(-centerAngle);
  const from = state.wheelRotation;
  const delta = (targetRotationNorm - normalizeAngle(from) + 360) % 360;
  const to = from + 8 * 360 + delta;
  return animateRotation({ from, to, duration: 5800, onUpdate: applyWheelRotation }).then(() => {
    applyWheelRotation(to);
    highlightPrize(prizeAmount);
  });
}

function animateUpgradeWheel(success) {
  const targetRotationNorm = normalizeAngle(success ? -90 : -270);
  const from = state.upgradeRotation;
  const delta = (targetRotationNorm - normalizeAngle(from) + 360) % 360;
  const to = from + 6 * 360 + delta;
  return animateRotation({ from, to, duration: 4200, onUpdate: applyUpgradeRotation }).then(() => applyUpgradeRotation(to));
}

async function loadConfig() {
  const data = await api('/api/config');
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
    } else {
      state.spinId = '';
      showResultCard(0, data.message, 'Апгрейд не зашёл', false, false);
      state.currentPrize = 0;
      await loadRecentWins();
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
  } catch (error) {
    setStatus(error.message, 'error');
  } finally {
    setLoading(els.claimBtn, false);
    setBusy(false);
  }
}

window.addEventListener('resize', () => state.prizes.length && buildWheel(state.prizes));
els.siteLogin.addEventListener('keydown', (event) => { if (event.key === 'Enter') checkLogin(); });
['checkBtn','spinBtn','upgradeBtn','claimBtn'].forEach((key) => {
  const btn = els[key];
  btn?.addEventListener('touchstart', () => btn.classList.add('is-touching'), { passive: true });
  ['touchend','touchcancel'].forEach((evt) => btn?.addEventListener(evt, () => btn.classList.remove('is-touching'), { passive: true }));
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
  await restoreSession();
  applyUpgradeRotation(0);
  setBusy(false);
})();
