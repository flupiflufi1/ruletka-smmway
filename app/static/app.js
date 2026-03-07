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
  wheelRotor: document.getElementById('wheelRotor'),
  wheelSegments: document.getElementById('wheelSegments'),
  wheelLabels: document.getElementById('wheelLabels'),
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
  wheelRotation: 0,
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

function normalizeAngle(value) {
  return ((value % 360) + 360) % 360;
}

function roundedDeg(value) {
  return Math.round(value * 100) / 100;
}

function placeWheelLabels() {
  const size = els.wheel.getBoundingClientRect().width || 260;
  const baseRadius = size * 0.31;
  state.sectors.forEach((sector, index) => {
    const holder = els.wheelLabels.children[index];
    if (!holder) return;
    const angle = (sector.center - 90) * (Math.PI / 180);

    let radiusFactor = 0.82;
    if (sector.sweep <= 22) radiusFactor = 0.94;
    else if (sector.sweep <= 40) radiusFactor = 0.88;
    else if (sector.sweep <= 90) radiusFactor = 0.84;
    else radiusFactor = 0.78;

    const dynamicRadius = baseRadius * radiusFactor;
    const x = 50 + Math.cos(angle) * (dynamicRadius / size) * 100;
    const y = 50 + Math.sin(angle) * (dynamicRadius / size) * 100;
    holder.style.left = `${roundedDeg(x)}%`;
    holder.style.top = `${roundedDeg(y)}%`;
    holder.style.transform = `translate(-50%, -50%) rotate(${-state.wheelRotation}deg)`;
  });
}

function applyWheelRotation(rotation) {
  state.wheelRotation = roundedDeg(rotation);
  els.wheelRotor.style.transform = `translateZ(0) rotate(${state.wheelRotation}deg)`;
  placeWheelLabels();
}

function placeUpgradeLabels() {
  const rotationRad = (state.upgradeRotation - 90) * (Math.PI / 180);
  const radiusPercent = 35;
  const winX = 50 + Math.cos(rotationRad) * radiusPercent;
  const winY = 50 + Math.sin(rotationRad) * radiusPercent;
  const loseX = 50 + Math.cos(rotationRad + Math.PI) * radiusPercent;
  const loseY = 50 + Math.sin(rotationRad + Math.PI) * radiusPercent;
  els.upgradeWinLabel.style.left = `${roundedDeg(winX)}%`;
  els.upgradeWinLabel.style.top = `${roundedDeg(winY)}%`;
  els.upgradeLoseLabel.style.left = `${roundedDeg(loseX)}%`;
  els.upgradeLoseLabel.style.top = `${roundedDeg(loseY)}%`;
  els.upgradeWinLabel.style.transform = `translate(-50%, -50%) rotate(${-state.upgradeRotation}deg)`;
  els.upgradeLoseLabel.style.transform = `translate(-50%, -50%) rotate(${-state.upgradeRotation}deg)`;
}

function applyUpgradeRotation(rotation) {
  state.upgradeRotation = roundedDeg(rotation);
  els.upgradeRotor.style.transform = `translateZ(0) rotate(${state.upgradeRotation}deg)`;
  placeUpgradeLabels();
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

  const totalChance = state.prizes.reduce((sum, prize) => sum + Number(prize.chance_percent || 0), 0) || state.prizes.length;
  let cursor = 0;
  state.sectors = state.prizes.map((prize, index) => {
    const chance = Number(prize.chance_percent || 0);
    const sweep = (chance / totalChance) * 360;
    const sector = {
      ...prize,
      start: cursor,
      end: cursor + sweep,
      center: cursor + sweep / 2,
      sweep,
      color: wheelColors[index % wheelColors.length],
    };
    cursor += sweep;
    return sector;
  });

  const slices = state.sectors.map((sector) => `${sector.color} ${sector.start.toFixed(3)}deg ${sector.end.toFixed(3)}deg`);
  els.wheelSegments.style.background = `conic-gradient(from -90deg, ${slices.join(', ')})`;
  els.wheelSegments.style.filter = 'saturate(1.08) brightness(1.03)';
  els.wheelLabels.innerHTML = '';

  state.sectors.forEach((sector) => {
    const holder = document.createElement('div');
    holder.className = 'wheel-label-holder';
    const text = document.createElement('div');
    text.className = 'wheel-label-text';
    text.textContent = sector.label;
    if (sector.sweep < 28) text.classList.add('is-tiny');
    else if (sector.sweep < 60) text.classList.add('is-small');
    else if (sector.sweep > 150) text.classList.add('is-large');
    holder.appendChild(text);
    els.wheelLabels.appendChild(holder);
  });

  placeWheelLabels();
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

function findSectorByAmount(amount) {
  return state.sectors.find((sector) => Number(sector.amount) === Number(amount));
}

function animateMainWheel(prizeAmount) {
  const sector = findSectorByAmount(prizeAmount);
  if (!sector) return Promise.resolve();
  const targetRotationNorm = normalizeAngle(-sector.center);
  const from = state.wheelRotation;
  const delta = (targetRotationNorm - normalizeAngle(from) + 360) % 360;
  const to = from + 10 * 360 + delta;
  return animateRotation({ from, to, duration: 7600, onUpdate: applyWheelRotation }).then(() => {
    applyWheelRotation(to);
    highlightPrize(prizeAmount);
    els.wheel.classList.add('is-finished');
    setTimeout(() => els.wheel.classList.remove('is-finished'), 700);
  });
}

function animateUpgradeWheel(success) {
  const targetRotationNorm = normalizeAngle(success ? 0 : 180);
  const from = state.upgradeRotation;
  const delta = (targetRotationNorm - normalizeAngle(from) + 360) % 360;
  const to = from + 7 * 360 + delta;
  return animateRotation({ from, to, duration: 5200, onUpdate: applyUpgradeRotation }).then(() => applyUpgradeRotation(to));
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
  if (state.prizes.length) buildWheel(state.prizes);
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
  applyWheelRotation(0);
  applyUpgradeRotation(0);
  await restoreSession();
  setBusy(false);
})();
