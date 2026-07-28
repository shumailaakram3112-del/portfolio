'use strict';

/* ==================== Storage keys ==================== */
const ALARMS_KEY = 'alarmApp.alarms';
const THEME_KEY = 'alarmApp.theme';
const FORMAT_KEY = 'alarmApp.use24h';
const SEEDED_KEY = 'alarmApp.seeded';

/* ==================== Repeat presets ==================== */
const PRESETS = {
  once: [],
  daily: [0, 1, 2, 3, 4, 5, 6],
  weekdays: [1, 2, 3, 4, 5],
  weekends: [0, 6],
};
const DAY_NAMES = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const SOUND_NAMES = { classic: 'Classic Beep', digital: 'Digital', chime: 'Chime', gentle: 'Gentle Rise' };

/* ==================== Alarm audio (Web Audio synth) ==================== */
const AlarmAudio = (() => {
  let ctx = null;
  let intervalId = null;

  function getCtx() {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    return ctx;
  }

  function unlock() {
    try {
      const ac = getCtx();
      if (ac.state === 'suspended') ac.resume();
    } catch (e) { /* audio unsupported */ }
  }

  function beep(freq, duration, startDelay, type = 'sine', volume = 0.35) {
    const ac = getCtx();
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    osc.connect(gain).connect(ac.destination);
    const t0 = ac.currentTime + startDelay;
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(volume, t0 + 0.02);
    gain.gain.linearRampToValueAtTime(0, t0 + duration);
    osc.start(t0);
    osc.stop(t0 + duration + 0.03);
  }

  const patterns = {
    classic: () => { beep(880, 0.15, 0); beep(880, 0.15, 0.25); },
    digital: () => { beep(1200, 0.08, 0, 'square', 0.22); beep(1200, 0.08, 0.16, 'square', 0.22); beep(1200, 0.08, 0.32, 'square', 0.22); },
    chime: () => { beep(660, 0.4, 0, 'sine', 0.3); beep(880, 0.4, 0.15, 'sine', 0.25); beep(1320, 0.5, 0.3, 'sine', 0.2); },
    gentle: () => { beep(440, 0.6, 0, 'sine', 0.18); beep(554, 0.6, 0.3, 'sine', 0.2); },
  };

  function play(soundId) {
    stop();
    unlock();
    const fn = patterns[soundId] || patterns.classic;
    fn();
    intervalId = setInterval(fn, 1400);
  }

  function stop() {
    if (intervalId) {
      clearInterval(intervalId);
      intervalId = null;
    }
  }

  return { play, stop, unlock, patterns: Object.keys(patterns) };
})();

/* ==================== State ==================== */
let alarms = [];
let use24h = false;
let searchQuery = '';
let editingId = null;
let currentRepeatType = 'once';
let currentDays = [];
let activeRingingAlarm = null;
let hourWheel = null;
let minuteWheel = null;
let ampmWheel = null;

/* ==================== DOM refs ==================== */
let statusClockEl, searchToggleBtn, formatToggleBtn, themeToggleBtn, searchBarEl, searchInputEl,
    clearSearchBtn, nextAlarmBanner, nextAlarmTimeEl, alarmListEl, emptyStateEl, addAlarmBtn,
    sheetBackdrop, alarmSheet, sheetTitleEl, cancelSheetBtn, saveSheetBtn, hourColEl, minuteColEl,
    ampmColEl, labelInputEl, repeatQuickEl, dayPillsEl, soundSelectEl, snoozeSelectEl,
    vibrateToggleEl, deleteAlarmBtn, ringOverlayEl, ringDateEl, ringTimeEl, ringLabelEl,
    snoozeBtn, dismissBtn, toastEl;

function cacheDom() {
  statusClockEl = document.getElementById('statusClock');
  searchToggleBtn = document.getElementById('searchToggleBtn');
  formatToggleBtn = document.getElementById('formatToggleBtn');
  themeToggleBtn = document.getElementById('themeToggleBtn');
  searchBarEl = document.getElementById('searchBar');
  searchInputEl = document.getElementById('searchInput');
  clearSearchBtn = document.getElementById('clearSearchBtn');
  nextAlarmBanner = document.getElementById('nextAlarmBanner');
  nextAlarmTimeEl = document.getElementById('nextAlarmTime');
  alarmListEl = document.getElementById('alarmList');
  emptyStateEl = document.getElementById('emptyState');
  addAlarmBtn = document.getElementById('addAlarmBtn');
  sheetBackdrop = document.getElementById('sheetBackdrop');
  alarmSheet = document.getElementById('alarmSheet');
  sheetTitleEl = document.getElementById('sheetTitle');
  cancelSheetBtn = document.getElementById('cancelSheetBtn');
  saveSheetBtn = document.getElementById('saveSheetBtn');
  hourColEl = document.getElementById('hourCol');
  minuteColEl = document.getElementById('minuteCol');
  ampmColEl = document.getElementById('ampmCol');
  labelInputEl = document.getElementById('labelInput');
  repeatQuickEl = document.getElementById('repeatQuick');
  dayPillsEl = document.getElementById('dayPills');
  soundSelectEl = document.getElementById('soundSelect');
  snoozeSelectEl = document.getElementById('snoozeSelect');
  vibrateToggleEl = document.getElementById('vibrateToggle');
  deleteAlarmBtn = document.getElementById('deleteAlarmBtn');
  ringOverlayEl = document.getElementById('ringOverlay');
  ringDateEl = document.getElementById('ringDate');
  ringTimeEl = document.getElementById('ringTime');
  ringLabelEl = document.getElementById('ringLabel');
  snoozeBtn = document.getElementById('snoozeBtn');
  dismissBtn = document.getElementById('dismissBtn');
  toastEl = document.getElementById('toast');
}

/* ==================== Persistence ==================== */
function loadAlarms() {
  try {
    const raw = localStorage.getItem(ALARMS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}
function saveAlarms() {
  localStorage.setItem(ALARMS_KEY, JSON.stringify(alarms));
}
function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}
function seedDefaultsIfFirstRun() {
  if (localStorage.getItem(SEEDED_KEY)) return;
  localStorage.setItem(SEEDED_KEY, '1');
  if (alarms.length > 0) return;
  alarms.push(
    { id: generateId(), hour: 7, minute: 0, label: 'Wake up', enabled: true, repeatType: 'weekdays', days: [1, 2, 3, 4, 5], sound: 'classic', snoozeMinutes: 5, vibrate: true, snoozedUntil: null, _firedStamp: null },
    { id: generateId(), hour: 9, minute: 30, label: 'Weekend run', enabled: false, repeatType: 'weekends', days: [0, 6], sound: 'chime', snoozeMinutes: 10, vibrate: true, snoozedUntil: null, _firedStamp: null }
  );
  saveAlarms();
}

/* ==================== Formatting helpers ==================== */
function formatTimeParts(hour, minute) {
  const mm = String(minute).padStart(2, '0');
  if (use24h) {
    return { main: `${String(hour).padStart(2, '0')}:${mm}`, ampm: '' };
  }
  const ampm = hour >= 12 ? 'PM' : 'AM';
  let h12 = hour % 12;
  if (h12 === 0) h12 = 12;
  return { main: `${h12}:${mm}`, ampm };
}
function formatFullTime(hour, minute) {
  const { main, ampm } = formatTimeParts(hour, minute);
  return ampm ? `${main} ${ampm}` : main;
}
function formatRepeat(alarm) {
  if (alarm.repeatType === 'once') return 'Once';
  if (alarm.repeatType === 'daily') return 'Every day';
  if (alarm.repeatType === 'weekdays') return 'Weekdays';
  if (alarm.repeatType === 'weekends') return 'Weekends';
  return alarm.days.slice().sort((a, b) => a - b).map(d => DAY_NAMES[d]).join(' ');
}
function formatCountdown(ms) {
  const totalMin = Math.max(0, Math.round(ms / 60000));
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h === 0) return `${m} min`;
  return `${h}h ${m}m`;
}

/* ==================== Theme / format toggles ==================== */
function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem(THEME_KEY, theme);
}
function updateFormatBtnLabel() {
  formatToggleBtn.textContent = use24h ? '24H' : '12H';
}

/* ==================== Toast ==================== */
let toastTimeout = null;
function toast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('visible');
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => toastEl.classList.remove('visible'), 2200);
}

/* ==================== Notifications ==================== */
function requestNotificationPermission() {
  if ('Notification' in window && Notification.permission === 'default') {
    Notification.requestPermission();
  }
}
function showAlarmNotification(alarm) {
  if ('Notification' in window && Notification.permission === 'granted' && document.hidden) {
    try {
      new Notification(`⏰ ${alarm.label || 'Alarm'}`, { body: formatFullTime(alarm.hour, alarm.minute), tag: alarm.id });
    } catch (e) { /* ignore */ }
  }
}

/* ==================== Wheel time picker ==================== */
const WHEEL_ITEM_HEIGHT = 44;

function buildWheel(container, labels, initialIndex) {
  container.innerHTML = '';
  labels.forEach((label, i) => {
    const div = document.createElement('div');
    div.className = 'picker-item';
    div.textContent = label;
    div.dataset.index = String(i);
    container.appendChild(div);
  });

  let scrollTimeout = null;

  function updateSelectedClass() {
    const idx = clampIndex(Math.round(container.scrollTop / WHEEL_ITEM_HEIGHT));
    Array.from(container.children).forEach((el, i) => el.classList.toggle('selected', i === idx));
    return idx;
  }
  function clampIndex(i) {
    return Math.max(0, Math.min(labels.length - 1, i));
  }
  function selectIndex(i, smooth = true) {
    container.scrollTo({ top: clampIndex(i) * WHEEL_ITEM_HEIGHT, behavior: smooth ? 'smooth' : 'auto' });
  }

  container.addEventListener('scroll', () => {
    updateSelectedClass();
    clearTimeout(scrollTimeout);
    scrollTimeout = setTimeout(() => {
      const idx = clampIndex(Math.round(container.scrollTop / WHEEL_ITEM_HEIGHT));
      selectIndex(idx);
      updateSelectedClass();
    }, 120);
  });
  container.addEventListener('click', (e) => {
    const item = e.target.closest('.picker-item');
    if (!item) return;
    selectIndex(Number(item.dataset.index));
  });

  selectIndex(initialIndex, false);
  updateSelectedClass();

  return {
    get: () => clampIndex(Math.round(container.scrollTop / WHEEL_ITEM_HEIGHT)),
  };
}

function buildTimeWheels(hour24, minute) {
  if (use24h) {
    ampmColEl.style.display = 'none';
    const hourLabels = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
    hourWheel = buildWheel(hourColEl, hourLabels, hour24);
    ampmWheel = null;
  } else {
    ampmColEl.style.display = '';
    const hourLabels = Array.from({ length: 12 }, (_, i) => String(i + 1));
    let h12 = hour24 % 12;
    if (h12 === 0) h12 = 12;
    hourWheel = buildWheel(hourColEl, hourLabels, h12 - 1);
    ampmWheel = buildWheel(ampmColEl, ['AM', 'PM'], hour24 >= 12 ? 1 : 0);
  }
  const minuteLabels = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));
  minuteWheel = buildWheel(minuteColEl, minuteLabels, minute);
}
function getPickerValues() {
  const minute = minuteWheel.get();
  if (use24h) {
    return { hour: hourWheel.get(), minute };
  }
  const h12idx = hourWheel.get();
  const ampmIdx = ampmWheel.get();
  let hour = (h12idx + 1) % 12;
  if (ampmIdx === 1) hour += 12;
  return { hour, minute };
}

/* ==================== Repeat UI ==================== */
function buildDayPills() {
  dayPillsEl.innerHTML = '';
  DAY_NAMES.forEach((name, i) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'day-pill';
    btn.textContent = name;
    btn.dataset.day = String(i);
    btn.addEventListener('click', () => {
      if (currentDays.includes(i)) currentDays = currentDays.filter(d => d !== i);
      else currentDays = [...currentDays, i];
      currentRepeatType = matchPreset(currentDays);
      syncRepeatUI();
    });
    dayPillsEl.appendChild(btn);
  });
}
function matchPreset(days) {
  const sorted = [...days].sort().join(',');
  for (const key of ['daily', 'weekdays', 'weekends']) {
    if ([...PRESETS[key]].sort().join(',') === sorted) return key;
  }
  return days.length ? 'custom' : 'once';
}
function syncRepeatUI() {
  repeatQuickEl.querySelectorAll('.chip').forEach(chip => {
    chip.classList.toggle('active', chip.dataset.repeat === currentRepeatType);
  });
  dayPillsEl.style.display = currentRepeatType === 'once' ? 'none' : 'flex';
  dayPillsEl.querySelectorAll('.day-pill').forEach(pill => {
    pill.classList.toggle('active', currentDays.includes(Number(pill.dataset.day)));
  });
}

/* ==================== Sound select ==================== */
function populateSoundSelect() {
  soundSelectEl.innerHTML = '';
  AlarmAudio.patterns.forEach(id => {
    const opt = document.createElement('option');
    opt.value = id;
    opt.textContent = SOUND_NAMES[id] || id;
    soundSelectEl.appendChild(opt);
  });
}

/* ==================== Sheet open/close ==================== */
function defaultNextHour() {
  return (new Date().getHours() + 1) % 24;
}
function openSheet(alarm) {
  editingId = alarm ? alarm.id : null;
  sheetTitleEl.textContent = alarm ? 'Edit Alarm' : 'Add Alarm';
  deleteAlarmBtn.hidden = !alarm;
  labelInputEl.value = alarm ? alarm.label : '';
  const hour = alarm ? alarm.hour : defaultNextHour();
  const minute = alarm ? alarm.minute : 0;
  currentRepeatType = alarm ? alarm.repeatType : 'once';
  currentDays = alarm ? [...alarm.days] : [];
  soundSelectEl.value = alarm ? alarm.sound : AlarmAudio.patterns[0];
  snoozeSelectEl.value = alarm ? String(alarm.snoozeMinutes) : '5';
  vibrateToggleEl.checked = alarm ? alarm.vibrate : true;

  buildTimeWheels(hour, minute);
  syncRepeatUI();

  sheetBackdrop.classList.add('visible');
  alarmSheet.classList.add('open');
  alarmSheet.setAttribute('aria-hidden', 'false');
}
function closeSheet() {
  sheetBackdrop.classList.remove('visible');
  alarmSheet.classList.remove('open');
  alarmSheet.setAttribute('aria-hidden', 'true');
  editingId = null;
}

/* ==================== CRUD ==================== */
function saveAlarmFromSheet() {
  AlarmAudio.unlock();
  requestNotificationPermission();
  const { hour, minute } = getPickerValues();
  const label = labelInputEl.value.trim();
  const sound = soundSelectEl.value;
  const snoozeMinutes = Number(snoozeSelectEl.value);
  const vibrate = vibrateToggleEl.checked;

  if (editingId) {
    const alarm = alarms.find(a => a.id === editingId);
    if (alarm) {
      Object.assign(alarm, { hour, minute, label, repeatType: currentRepeatType, days: [...currentDays], sound, snoozeMinutes, vibrate });
      alarm._firedStamp = null;
      toast('Alarm updated');
    }
  } else {
    alarms.push({
      id: generateId(), hour, minute, label, enabled: true,
      repeatType: currentRepeatType, days: [...currentDays],
      sound, snoozeMinutes, vibrate, snoozedUntil: null, _firedStamp: null,
    });
    toast('Alarm added');
  }
  saveAlarms();
  render();
  closeSheet();
}
function removeAlarm(id) {
  const cardEl = alarmListEl.querySelector(`[data-id="${id}"]`);
  const finish = () => {
    alarms = alarms.filter(a => a.id !== id);
    saveAlarms();
    render();
  };
  if (cardEl) {
    cardEl.classList.add('removing');
    setTimeout(finish, 280);
  } else {
    finish();
  }
  toast('Alarm deleted');
}

/* ==================== List rendering ==================== */
function buildAlarmCard(alarm) {
  const li = document.createElement('li');
  li.className = 'alarm-card' + (alarm.enabled ? '' : ' disabled');
  li.dataset.id = alarm.id;

  const bgDelete = document.createElement('div');
  bgDelete.className = 'alarm-card-bg-delete';
  const delBtn = document.createElement('button');
  delBtn.className = 'delete-reveal-btn';
  delBtn.textContent = 'Delete';
  bgDelete.appendChild(delBtn);

  const content = document.createElement('div');
  content.className = 'alarm-card-content';

  const main = document.createElement('div');
  main.className = 'alarm-main';
  const timeParts = formatTimeParts(alarm.hour, alarm.minute);
  const timeEl = document.createElement('div');
  timeEl.className = 'alarm-time';
  timeEl.innerHTML = timeParts.main + (timeParts.ampm ? ` <span class="ampm">${timeParts.ampm}</span>` : '');

  const metaEl = document.createElement('div');
  metaEl.className = 'alarm-meta';
  const labelEl = document.createElement('span');
  labelEl.className = 'alarm-label';
  labelEl.textContent = alarm.label || 'Alarm';
  const repeatEl = document.createElement('span');
  repeatEl.className = 'alarm-repeat';
  repeatEl.textContent = formatRepeat(alarm);
  metaEl.appendChild(labelEl);
  metaEl.appendChild(repeatEl);

  main.appendChild(timeEl);
  main.appendChild(metaEl);

  const switchLabel = document.createElement('label');
  switchLabel.className = 'switch';
  const toggleInput = document.createElement('input');
  toggleInput.type = 'checkbox';
  toggleInput.checked = alarm.enabled;
  const slider = document.createElement('span');
  slider.className = 'slider';
  switchLabel.appendChild(toggleInput);
  switchLabel.appendChild(slider);

  content.appendChild(main);
  content.appendChild(switchLabel);
  li.appendChild(bgDelete);
  li.appendChild(content);

  toggleInput.addEventListener('change', () => {
    alarm.enabled = toggleInput.checked;
    if (!alarm.enabled) alarm.snoozedUntil = null;
    li.classList.toggle('disabled', !alarm.enabled);
    saveAlarms();
    updateNextAlarmBanner(new Date());
  });

  attachCardInteractions(li, content, delBtn, alarm);
  return li;
}

function attachCardInteractions(li, content, delBtn, alarm) {
  let startX = 0;
  let dx = 0;
  let dragging = false;

  content.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.switch')) return;
    dragging = true;
    startX = e.clientX;
    dx = 0;
    content.classList.add('dragging');
    content.setPointerCapture(e.pointerId);
  });
  content.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    dx = Math.max(-90, Math.min(0, e.clientX - startX));
    content.style.transform = `translateX(${dx}px)`;
  });
  function endDrag() {
    if (!dragging) return;
    dragging = false;
    content.classList.remove('dragging');
    if (dx < -60) {
      dx = -90;
      content.style.transform = 'translateX(-90px)';
    } else {
      dx = 0;
      content.style.transform = '';
    }
  }
  content.addEventListener('pointerup', endDrag);
  content.addEventListener('pointercancel', endDrag);

  content.addEventListener('click', (e) => {
    if (e.target.closest('.switch')) return;
    if (dx <= -60) {
      dx = 0;
      content.style.transform = '';
      return;
    }
    if (Math.abs(dx) > 6) return;
    openSheet(alarm);
  });

  delBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    removeAlarm(alarm.id);
  });
}

function render() {
  const query = searchQuery.trim().toLowerCase();
  const filtered = alarms
    .filter(a => !query || (a.label || '').toLowerCase().includes(query) || formatFullTime(a.hour, a.minute).toLowerCase().includes(query))
    .sort((a, b) => (a.hour * 60 + a.minute) - (b.hour * 60 + b.minute));

  alarmListEl.innerHTML = '';
  filtered.forEach(alarm => alarmListEl.appendChild(buildAlarmCard(alarm)));

  emptyStateEl.classList.toggle('visible', alarms.length === 0);
  updateNextAlarmBanner(new Date());
}

/* ==================== Next alarm banner ==================== */
function alarmRepeatsOn(alarm, dow) {
  if (alarm.repeatType === 'once') return true;
  return alarm.days.includes(dow);
}
function nextOccurrence(alarm, now) {
  for (let addDays = 0; addDays < 8; addDays++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + addDays, alarm.hour, alarm.minute, 0, 0);
    if (d <= now) continue;
    if (alarm.repeatType === 'once') return d;
    if (alarm.days.includes(d.getDay())) return d;
  }
  return null;
}
function computeNextAlarm(now) {
  let best = null;
  alarms.forEach(alarm => {
    if (!alarm.enabled) return;
    const candidate = alarm.snoozedUntil ? new Date(alarm.snoozedUntil) : nextOccurrence(alarm, now);
    if (candidate && (!best || candidate < best.date)) best = { date: candidate, alarm };
  });
  return best;
}
function updateNextAlarmBanner(now) {
  const next = computeNextAlarm(now);
  if (!next) {
    nextAlarmBanner.hidden = true;
    return;
  }
  nextAlarmBanner.hidden = false;
  const diffMs = next.date - now;
  nextAlarmTimeEl.textContent = `${formatCountdown(diffMs)} · ${next.alarm.label || 'Alarm'}`;
}

/* ==================== Alarm triggering ==================== */
function checkAlarms(now) {
  const hh = now.getHours();
  const mm = now.getMinutes();
  const dow = now.getDay();
  const stampMinute = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}-${hh}-${mm}`;

  alarms.forEach(alarm => {
    if (!alarm.enabled) return;
    if (alarm.snoozedUntil) {
      if (now.getTime() >= alarm.snoozedUntil) {
        alarm.snoozedUntil = null;
        triggerAlarm(alarm);
      }
      return;
    }
    if (alarm._firedStamp === stampMinute) return;
    if (alarm.hour === hh && alarm.minute === mm && alarmRepeatsOn(alarm, dow)) {
      alarm._firedStamp = stampMinute;
      triggerAlarm(alarm);
    }
  });
}

function triggerAlarm(alarm) {
  activeRingingAlarm = alarm;
  ringTimeEl.textContent = formatFullTime(alarm.hour, alarm.minute);
  ringLabelEl.textContent = alarm.label || 'Alarm';
  ringDateEl.textContent = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
  ringOverlayEl.classList.add('visible');
  ringOverlayEl.classList.toggle('vibrating', !!alarm.vibrate);
  ringOverlayEl.setAttribute('aria-hidden', 'false');

  AlarmAudio.play(alarm.sound);
  if (alarm.vibrate && navigator.vibrate) {
    navigator.vibrate([600, 300, 600, 300, 600, 300, 600]);
  }
  showAlarmNotification(alarm);
  saveAlarms();
}

function hideRingOverlay() {
  ringOverlayEl.classList.remove('visible', 'vibrating');
  ringOverlayEl.setAttribute('aria-hidden', 'true');
}
function dismissRinging() {
  AlarmAudio.stop();
  if (navigator.vibrate) navigator.vibrate(0);
  if (activeRingingAlarm) {
    if (activeRingingAlarm.repeatType === 'once') activeRingingAlarm.enabled = false;
    activeRingingAlarm.snoozedUntil = null;
  }
  hideRingOverlay();
  saveAlarms();
  render();
  activeRingingAlarm = null;
}
function snoozeRinging() {
  AlarmAudio.stop();
  if (navigator.vibrate) navigator.vibrate(0);
  if (activeRingingAlarm) {
    const mins = activeRingingAlarm.snoozeMinutes || 5;
    if (mins > 0) {
      activeRingingAlarm.snoozedUntil = Date.now() + mins * 60000;
      toast(`Snoozed for ${mins} min`);
    } else {
      if (activeRingingAlarm.repeatType === 'once') activeRingingAlarm.enabled = false;
    }
  }
  hideRingOverlay();
  saveAlarms();
  render();
  activeRingingAlarm = null;
}

/* ==================== Clock tick ==================== */
function updateStatusClock(now) {
  const h = now.getHours();
  const m = now.getMinutes();
  const { main, ampm } = formatTimeParts(h, m);
  statusClockEl.textContent = ampm ? `${main} ${ampm}` : main;
}
function tick() {
  const now = new Date();
  updateStatusClock(now);
  checkAlarms(now);
  updateNextAlarmBanner(now);
}

/* ==================== Static listeners ==================== */
function attachStaticListeners() {
  addAlarmBtn.addEventListener('click', () => openSheet(null));
  cancelSheetBtn.addEventListener('click', closeSheet);
  sheetBackdrop.addEventListener('click', closeSheet);
  saveSheetBtn.addEventListener('click', saveAlarmFromSheet);
  deleteAlarmBtn.addEventListener('click', () => {
    if (!editingId) return;
    removeAlarm(editingId);
    closeSheet();
  });

  repeatQuickEl.querySelectorAll('.chip').forEach(chip => {
    chip.addEventListener('click', () => {
      const type = chip.dataset.repeat;
      currentRepeatType = type;
      currentDays = [...PRESETS[type]];
      syncRepeatUI();
    });
  });

  themeToggleBtn.addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    applyTheme(current);
  });

  formatToggleBtn.addEventListener('click', () => {
    use24h = !use24h;
    localStorage.setItem(FORMAT_KEY, use24h ? '1' : '0');
    updateFormatBtnLabel();
    render();
  });

  searchToggleBtn.addEventListener('click', () => {
    const isOpen = searchBarEl.classList.toggle('open');
    if (isOpen) {
      searchInputEl.focus();
    } else {
      searchInputEl.value = '';
      searchQuery = '';
      searchBarEl.classList.remove('has-text');
      render();
    }
  });
  searchInputEl.addEventListener('input', () => {
    searchQuery = searchInputEl.value;
    searchBarEl.classList.toggle('has-text', searchQuery.length > 0);
    render();
  });
  clearSearchBtn.addEventListener('click', () => {
    searchInputEl.value = '';
    searchQuery = '';
    searchBarEl.classList.remove('has-text');
    render();
    searchInputEl.focus();
  });

  snoozeBtn.addEventListener('click', snoozeRinging);
  dismissBtn.addEventListener('click', dismissRinging);

  document.addEventListener('pointerdown', () => AlarmAudio.unlock(), { once: true });
}

/* ==================== Init ==================== */
function init() {
  cacheDom();
  alarms = loadAlarms();
  seedDefaultsIfFirstRun();

  use24h = localStorage.getItem(FORMAT_KEY) === '1';
  updateFormatBtnLabel();

  const savedTheme = localStorage.getItem(THEME_KEY) ||
    (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
  applyTheme(savedTheme);

  populateSoundSelect();
  buildDayPills();
  attachStaticListeners();

  render();
  tick();
  setInterval(tick, 1000);
}

document.addEventListener('DOMContentLoaded', init);
