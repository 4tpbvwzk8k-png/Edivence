// ---------- Constants ----------
const STORE_KEY = "detective-cases-v2";
const SOUND_KEY = "detective-sound";

const STATUSES = {
  open: "В работе",
  cold: "Заморожено",
  closed: "Раскрыто"
};

const PRIORITIES = {
  high: "Высокий",
  mid: "Средний",
  low: "Низкий"
};

const EVIDENCE_TYPES = [
  "Физическая",
  "Биологическая",
  "Оружие",
  "Следы",
  "Документ",
  "Фото и видео",
  "Показания",
  "Цифровая"
];
const EVIDENCE_STATES = ["Собрана", "На экспертизе", "Проверена"];
const SUSPECT_STATES = [
  "Подозреваемый",
  "Основной подозреваемый",
  "Есть алиби",
  "Исключён",
  "Арестован",
  "Свидетель"
];
const OPPORTUNITIES = [
  "Не установлена",
  "Не было возможности",
  "Сомнительна",
  "Была возможность",
  "Подтверждена"
];

const PHOTO_ICON =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="11" r="2"/><path d="M21 16l-5-5-8 8"/></svg>';
const THEORY_STATES = ["Проверяется", "Подтверждена", "Опровергнута"];

const TABS = [
  { key: "evidence", label: "Улики" },
  { key: "suspects", label: "Люди" },
  { key: "board", label: "Доска" },
  { key: "timeline", label: "Хронология" },
  { key: "theories", label: "Версии" },
  { key: "notes", label: "Заметки" }
];

// ---------- State ----------
let cases = load();
let currentId = null;
let tab = "evidence";
let filter = "all";
let query = "";

const $ = (id) => document.getElementById(id);

// ---------- Helpers ----------
function uid() {
  return Math.random().toString(36).slice(2, 9);
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function fmt(date) {
  if (!date) return "";
  return new Date(date).toLocaleDateString("ru-RU", {
    day: "numeric",
    month: "long",
    year: "numeric"
  });
}

function esc(text) {
  const div = document.createElement("div");
  div.textContent = text == null ? "" : text;
  return div.innerHTML;
}

function pad(n) {
  return String(n).padStart(3, "0");
}

function toast(text) {
  const el = $("toast");
  el.textContent = text;
  el.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove("show"), 1800);
}

// ---------- Storage ----------
function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE_KEY));
    if (Array.isArray(saved)) return migrate(saved);
  } catch (e) {}
  return [];
}

// Brings older saved cases to the current structure
function migrate(list) {
  list.forEach((c) => {
    c.board = c.board || { nodes: [], links: [] };
    c.evidence.forEach((e) => {
      if (!Array.isArray(e.suspects)) e.suspects = e.suspect ? [e.suspect] : [];
      delete e.suspect;
    });
  });
  return list;
}

function save() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(cases));
  } catch (e) {
    toast("Не хватает места в памяти. Уберите часть фото.");
  }
}

// Shrinks a photo so that it fits into local storage.
// Uses an object URL instead of a data URL: camera photos are huge,
// and a second copy in memory can make the phone close the page.
function resizeImage(file, max = 720) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();

    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("bad image"));
    };

    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      const result = canvas.toDataURL("image/jpeg", 0.72);

      // Free the memory right away
      canvas.width = 0;
      canvas.height = 0;
      URL.revokeObjectURL(url);
      resolve(result);
    };

    img.src = url;
  });
}

// ---------- Session: remember where the user was ----------
const UI_KEY = "detective-ui";
const DRAFT_KEY = "detective-draft";

function saveUi() {
  localStorage.setItem(UI_KEY, JSON.stringify({ id: currentId, tab }));
}

function currentCase() {
  return cases.find((c) => c.id === currentId);
}

function nextNumber() {
  return cases.reduce((max, c) => Math.max(max, c.number), 0) + 1;
}

// ---------- Sound (synthesized, no files) ----------
let soundOn = localStorage.getItem(SOUND_KEY) !== "off";
let audioCtx = null;

function getCtx() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  audioCtx = audioCtx || new Ctx();
  if (audioCtx.state === "suspended") audioCtx.resume();
  return audioCtx;
}

function tone(freq, dur, opts = {}) {
  if (!soundOn) return;
  const ctx = getCtx();
  if (!ctx) return;
  const { type = "sine", vol = 0.07, delay = 0, slide = 0 } = opts;
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slide) osc.frequency.exponentialRampToValueAtTime(slide, t + dur);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur);
}

function noise(dur, vol) {
  if (!soundOn) return;
  const ctx = getCtx();
  if (!ctx) return;
  const buffer = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  }
  const src = ctx.createBufferSource();
  const gain = ctx.createGain();
  gain.gain.value = vol;
  src.buffer = buffer;
  src.connect(gain);
  gain.connect(ctx.destination);
  src.start();
}

const sound = {
  click() {
    tone(560, 0.05, { type: "triangle", vol: 0.05 });
  },
  open() {
    tone(330, 0.09, { type: "triangle" });
    tone(494, 0.14, { type: "triangle", delay: 0.07 });
  },
  back() {
    tone(494, 0.08, { type: "triangle" });
    tone(330, 0.12, { type: "triangle", delay: 0.06 });
  },
  save() {
    tone(523, 0.1, { type: "triangle" });
    tone(784, 0.22, { type: "triangle", delay: 0.09 });
  },
  remove() {
    tone(320, 0.28, { type: "sawtooth", vol: 0.04, slide: 70 });
  },
  stamp() {
    tone(130, 0.2, { type: "square", vol: 0.1, slide: 45 });
    noise(0.1, 0.12);
  },
  error() {
    tone(180, 0.14, { type: "square", vol: 0.04 });
    tone(150, 0.2, { type: "square", vol: 0.04, delay: 0.14 });
  }
};

function drawSoundIcon() {
  const on = '<path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16 9a4 4 0 010 6M18.5 6.5a8 8 0 010 11"/>';
  const off = '<path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M17 9l5 6M22 9l-5 6"/>';
  $("soundBtn").innerHTML =
    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${soundOn ? on : off}</svg>`;
  $("soundBtn").setAttribute("aria-pressed", soundOn);
}

function toggleSound() {
  soundOn = !soundOn;
  localStorage.setItem(SOUND_KEY, soundOn ? "on" : "off");
  drawSoundIcon();
  sound.click();
  toast(soundOn ? "Звук включён" : "Звук выключен");
}
