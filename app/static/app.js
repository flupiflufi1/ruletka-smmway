const tg = window.Telegram?.WebApp;
if (tg) {
  tg.ready();
  tg.expand();
  tg.enableClosingConfirmation();
}

const els = {
  appTitle: document.getElementById("appTitle"),
  siteLogin: document.getElementById("siteLogin"),
  authCard: document.getElementById("authCard"),
  checkBtn: document.getElementById("checkBtn"),
  accessCode: document.getElementById("accessCode"),
  spinBtn: document.getElementById("spinBtn"),
  upgradeBtn: document.getElementById("upgradeBtn"),
  claimBtn: document.getElementById("claimBtn"),
  gameCard: document.getElementById("gameCard"),
  resultCard: document.getElementById("resultCard"),
  resultAmount: document.getElementById("resultAmount"),
  resultText: document.getElementById("resultText"),
  resultMode: document.getElementById("resultMode"),
  statusBox: document.getElementById("statusBox"),
  prizesList: document.getElementById("prizesList"),
  recentWins: document.getElementById("recentWins"),
  wheel: document.getElementById("wheel"),
  wheelSegments: document.getElementById("wheelSegments"),
  wheelLabels: document.getElementById("wheelLabels"),
  upgradeWheel: document.getElementById("upgradeWheel"),
  upgradeStage: document.getElementById("upgradeStage"),
  loginBadge: document.getElementById("loginBadge"),
  tgBadge: document.getElementById("tgBadge"),
  upgradeChanceView: document.getElementById("upgradeChanceView"),
  cooldownView: document.getElementById("cooldownView"),
};

const wheelColors = ["#8f61ff", "#4d6fff", "#19b8ff", "#6e39f4", "#2753ff", "#a366ff", "#1d5ad4"];
const POINTER_ANGLE = -90;

const state = {
  siteLogin: localStorage.getItem("siteLogin") || "",
  accessCode: sessionStorage.getItem("accessCode") || "",
  spinId: "",
  currentPrize: 0,
  isAuthorized: false,
  isBusy: false,
  upgradeChancePercent: 50,
  spinCooldownSeconds: 4,
  prizes: [],
  wheelRotation: 0,
  upgradeRotation: 0,
};

els.siteLogin.value = state.siteLogin;
els.accessCode.value = state.accessCode;

function getTelegramUserFallback() {
  const user = tg?.initDataUnsafe?.user;
  if (user?.id) {
    return JSON.stringify({
      id: user.id,
      username: user.username || user.first_name || "unknown",
      first_name: user.first_name || "",
    });
  }
  return JSON.stringify({ id: 999999, username: "local_test" });
}

function buildHeaders(extra = {}) {
  return {
    "Content-Type": "application/json",
    "X-Telegram-User": getTelegramUserFallback(),
    "X-Telegram-Init-Data": tg?.initData || "",
    ...extra,
  };
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    method: options.method || "GET",
    headers: buildHeaders(options.headers || {}),
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  let data = null;
  try {
    data = await response.json();
  } catch (_) {
    data = null;
  }

  if (!response.ok) {
    throw new Error(data?.detail || "Ошибка запроса");
  }
  return data;
}

function setStatus(text, type = "neutral") {
  els.statusBox.textContent = text;
  els.statusBox.className = `status ${type}`;
}

function setLoading(button, isLoading, loadingText = "Загрузка...") {
  if (!button) return;
  if (isLoading) {
    button.dataset.originalText = button.textContent;
    button.textContent = loadingText;
    button.disabled = true;
  } else {
    button.textContent = button.dataset.originalText || button.textContent;
    button.disabled = false;
  }
}

function setBusy(flag) {
  state.isBusy = flag;
  if (flag) {
    els.spinBtn.disabled = true;
    els.upgradeBtn.disabled = true;
    els.claimBtn.disabled = true;
    return;
  }
  const hasSpin = Boolean(state.spinId);
  els.spinBtn.disabled = !state.isAuthorized || hasSpin;
  els.upgradeBtn.disabled = !hasSpin;
  els.claimBtn.disabled = !hasSpin;
}

function formatDate(value) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function setLabelUpright(label, currentWheelRotation) {
  const baseAngle = Number(label.dataset.angle || 0);
  label.style.transform = `rotate(${-(baseAngle + currentWheelRotation)}deg)`;
}

function applyWheelRotation(rotation) {
  state.wheelRotation = rotation;
  els.wheel.style.transform = `rotate(${rotation}deg)`;
  [...els.wheelLabels.querySelectorAll('.wheel-label-text')].forEach((label) => {
    setLabelUpright(label, rotation);
  });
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
      const elapsed = now - startedAt;
      const progress = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - progress, 4);
      const value = from + (to - from) * eased;
      onUpdate(value);
      if (progress < 1) {
        requestAnimationFrame(frame);
      } else {
        onUpdate(to);
        resolve();
      }
    }
    requestAnimationFrame(frame);
  });
}

function buildWheel(prizes) {
  state.prizes = Array.isArray(prizes) ? prizes : [];
  if (!state.prizes.length) return;

  const segmentSize = 360 / state.prizes.length;
  const slices = state.prizes.map((_, index) => {
    const start = (index * segmentSize).toFixed(2);
    const end = ((index + 1) * segmentSize).toFixed(2);
    return `${wheelColors[index % wheelColors.length]} ${start}deg ${end}deg`;
  });
  els.wheelSegments.style.background = `conic-gradient(from 0deg, ${slices.join(', ')})`;

  const wheelSize = els.wheel.clientWidth || 204;
  const labelRadius = Math.max(54, Math.min(76, Math.round(wheelSize * 0.36)));

  els.wheelLabels.innerHTML = '';
  state.prizes.forEach((prize, index) => {
    const conicCenterAngle = index * segmentSize + segmentSize / 2;
    const screenAngle = conicCenterAngle - 90;

    const holder = document.createElement('div');
    holder.className = 'wheel-label-holder';
    holder.style.transform = `translate(-50%, -50%) rotate(${screenAngle}deg) translateX(${labelRadius}px)`;

    const text = document.createElement('div');
    text.className = 'wheel-label-text';
    text.dataset.angle = String(screenAngle);
    text.textContent = prize.label;

    holder.appendChild(text);
    els.wheelLabels.appendChild(holder);
  });

  applyWheelRotation(state.wheelRotation);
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
      <strong>Готов к x2</strong>
    `;
    els.prizesList.appendChild(item);
  });
}

function highlightPrize(amount) {
  [...els.prizesList.querySelectorAll('.prize-item')].forEach((item) => {
    item.classList.toggle('active', Number(item.dataset.amount) === Number(amount));
  });
}

function renderRecentWins(items) {
  els.recentWins.innerHTML = '';
  if (!items?.length) {
    els.recentWins.innerHTML = '<div class="empty-list">Пока ещё нет завершённых выигрышей</div>';
    return;
  }
  items.forEach((item) => {
    const row = document.createElement('div');
    row.className = 'recent-item';
    const mode = item.upgraded ? (item.upgrade_success ? 'апгрейд зашёл' : 'апгрейд не зашёл') : 'забрал без апгрейда';
    row.innerHTML = `
      <div class="recent-left">
        <strong>${item.site_login}</strong>
        <span class="recent-meta">${mode} · ${formatDate(item.timestamp)}</span>
      </div>
      <strong>${item.final_prize} ₽</strong>
    `;
    els.recentWins.appendChild(row);
  });
}

function showGameCard() {
  els.authCard.classList.add('hidden');
  els.gameCard.classList.remove('hidden');
  els.loginBadge.textContent = state.siteLogin || 'Авторизован';
}

function showResultCard(amount, text, mode = 'Активный спин', hasActiveSpin = false) {
  els.resultAmount.textContent = `${amount} ₽`;
  els.resultText.textContent = text;
  els.resultMode.textContent = mode;
  els.resultCard.classList.remove('hidden');
  els.upgradeStage.classList.toggle('hidden', !hasActiveSpin);
}

function persistAccessCode(code) {
  state.accessCode = code || '';
  sessionStorage.setItem('accessCode', state.accessCode);
}

function persistLogin(login) {
  state.siteLogin = login;
  localStorage.setItem('siteLogin', login);
  els.loginBadge.textContent = login;
}

function showAuthCard() {
  els.authCard.classList.remove('hidden');
  els.gameCard.classList.add('hidden');
}

function amountToPrizeIndex(amount) {
  return state.prizes.findIndex((prize) => Number(prize.amount) === Number(amount));
}

function normalizeAngle(value) {
  return ((value % 360) + 360) % 360;
}

function animateMainWheel(prizeAmount) {
  const index = amountToPrizeIndex(prizeAmount);
  if (index < 0 || !state.prizes.length) return Promise.resolve();

  const segmentSize = 360 / state.prizes.length;
  const conicCenterAngle = index * segmentSize + segmentSize / 2;
  const targetRotationNorm = normalizeAngle(-conicCenterAngle);
  const from = state.wheelRotation;
  const fromNorm = normalizeAngle(from);
  const baseTurns = 8 * 360;
  const delta = (targetRotationNorm - fromNorm + 360) % 360;
  const to = from + baseTurns + delta;

  return animateRotation({
    from,
    to,
    duration: 6200,
    onUpdate: applyWheelRotation,
  }).then(() => {
    applyWheelRotation(to);
    highlightPrize(prizeAmount);
  });
}

function resetUpgradeWheel() {
  applyUpgradeRotation(state.upgradeRotation);
}

function animateUpgradeWheel(success) {
  const targetConicAngle = success ? 90 : 270;
  const targetRotationNorm = normalizeAngle(-targetConicAngle);
  const from = state.upgradeRotation;
  const fromNorm = normalizeAngle(from);
  const baseTurns = 7 * 360;
  const delta = (targetRotationNorm - fromNorm + 360) % 360;
  const to = from + baseTurns + delta;
  return animateRotation({
    from,
    to,
    duration: 4600,
    onUpdate: applyUpgradeRotation,
  }).then(() => applyUpgradeRotation(to));
}

async function loadConfig() {
  try {
    const data = await api('/api/config');
    els.appTitle.textContent = data.app_title;
    state.upgradeChancePercent = data.upgrade_chance_percent;
    state.spinCooldownSeconds = data.spin_cooldown_seconds;
    els.upgradeChanceView.textContent = `${data.upgrade_chance_percent}%`;
    els.cooldownView.textContent = `${data.spin_cooldown_seconds} сек`;
    els.tgBadge.textContent = tg?.initDataUnsafe?.user?.username ? `@${tg.initDataUnsafe.user.username}` : 'Telegram';
    renderPrizes(data.prizes || []);
    buildWheel(data.prizes || []);
  } catch (error) {
    setStatus(error.message, 'error');
  }
}

async function loadRecentWins() {
  try {
    const data = await api('/api/wins/recent');
    renderRecentWins(data.items || []);
  } catch (_) {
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
      persistLogin(data.site_login);
      state.isAuthorized = true;
      showGameCard();
    }

    await animateMainWheel(data.prize_amount);
    showResultCard(
      data.prize_amount,
      `У тебя уже есть активный выигрыш. Можешь забрать ${data.prize_amount} ₽ или отправить его в апгрейд ${state.upgradeChancePercent}/${100 - state.upgradeChancePercent}.`,
      'Восстановлен',
      true,
    );
    setStatus('Мы восстановили незавершённый спин', 'warn');
  } catch (_) {
    // тихий dev-фолбэк
  } finally {
    setBusy(false);
  }
}

async function checkLogin() {
  const siteLogin = els.siteLogin.value.trim();
  const accessCode = els.accessCode.value.trim();
  if (!siteLogin) {
    setStatus('Введи логин сайта', 'warn');
    return;
  }
  if (state.isBusy) return;

  setBusy(true);
  setLoading(els.checkBtn, true, 'Проверяем...');
  try {
    const data = await api('/api/auth/check', {
      method: 'POST',
      body: { site_login: siteLogin, access_code: accessCode || null },
    });

    if (!data.user_allowed) {
      state.isAuthorized = false;
      showAuthCard();
      setStatus(data.message, 'error');
      return;
    }

    persistAccessCode(accessCode);
    persistLogin(siteLogin);
    state.isAuthorized = true;
    showGameCard();
    const daysInfo = data.account_age_days != null ? `${data.account_age_days} дн.` : '—';
    const balanceInfo = data.balance_rub != null ? `${data.balance_rub} ₽` : '—';
    setStatus(`${data.message}. Возраст: ${daysInfo}. Баланс: ${balanceInfo}`, 'success');
    tg?.HapticFeedback?.notificationOccurred('success');
  } catch (error) {
    setStatus(error.message, 'error');
    tg?.HapticFeedback?.notificationOccurred('error');
  } finally {
    setLoading(els.checkBtn, false);
    setBusy(false);
  }
}

async function spin() {
  if (!state.isAuthorized) {
    setStatus('Сначала пройди проверку логина', 'warn');
    return;
  }
  if (state.spinId) {
    setStatus('Сначала заверши текущий выигрыш', 'warn');
    return;
  }
  if (state.isBusy) return;

  setBusy(true);
  setLoading(els.spinBtn, true, 'Крутим...');
  try {
    const data = await api('/api/spin', {
      method: 'POST',
      body: { site_login: state.siteLogin, access_code: state.accessCode || null },
    });

    await animateMainWheel(data.prize_amount);
    state.spinId = data.spin_id;
    state.currentPrize = data.prize_amount;
    showResultCard(
      data.prize_amount,
      `Выпал денежный приз. Можешь забрать его или рискнуть и отправить в апгрейд ${state.upgradeChancePercent}/${100 - state.upgradeChancePercent}.`,
      'Активный спин',
      true,
    );
    setStatus(data.message, 'success');
    tg?.HapticFeedback?.impactOccurred('medium');
  } catch (error) {
    setStatus(error.message, 'error');
    tg?.HapticFeedback?.notificationOccurred('error');
  } finally {
    setLoading(els.spinBtn, false);
    setBusy(false);
  }
}

async function upgrade() {
  if (!state.spinId) {
    setStatus('Нет активного выигрыша', 'warn');
    return;
  }
  if (state.isBusy) return;

  setBusy(true);
  setLoading(els.upgradeBtn, true, 'Апгрейд...');
  try {
    const data = await api('/api/upgrade', {
      method: 'POST',
      body: { spin_id: state.spinId },
    });

    await animateUpgradeWheel(Boolean(data.upgrade_success));
    state.spinId = '';
    state.currentPrize = data.final_amount;
    highlightPrize(data.final_amount);
    showResultCard(
      data.final_amount,
      data.message,
      data.upgrade_success ? 'Апгрейд удался' : 'Апгрейд не зашёл',
      false,
    );
    setStatus(data.upgrade_success ? 'Апгрейд успешен' : 'Апгрейд не зашёл', data.upgrade_success ? 'success' : 'error');
    tg?.HapticFeedback?.notificationOccurred(data.upgrade_success ? 'success' : 'error');
    await loadRecentWins();
  } catch (error) {
    setStatus(error.message, 'error');
  } finally {
    setLoading(els.upgradeBtn, false);
    setBusy(false);
  }
}

async function claim() {
  if (!state.spinId) {
    setStatus('Нет активного выигрыша', 'warn');
    return;
  }
  if (state.isBusy) return;

  setBusy(true);
  setLoading(els.claimBtn, true, 'Фиксируем...');
  try {
    const data = await api('/api/claim', { method: 'POST' });
    state.spinId = '';
    state.currentPrize = data.final_amount;
    highlightPrize(data.final_amount);
    showResultCard(data.final_amount, data.message, 'Приз зафиксирован', false);
    setStatus('Приз зафиксирован', 'success');
    tg?.HapticFeedback?.notificationOccurred('success');
    await loadRecentWins();
  } catch (error) {
    setStatus(error.message, 'error');
  } finally {
    setLoading(els.claimBtn, false);
    setBusy(false);
  }
}

window.addEventListener('resize', () => {
  if (state.prizes.length) buildWheel(state.prizes);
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
    state.isAuthorized = true;
    showGameCard();
    els.loginBadge.textContent = state.siteLogin;
  } else {
    showAuthCard();
  }
  await restoreSession();
  resetUpgradeWheel();
  setBusy(false);
})();
