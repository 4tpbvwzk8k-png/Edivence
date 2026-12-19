// ---------- Observations: a free journal, not tied to any case ----------
const OBS_KEY = "detective-observations";
const MODE_KEY = "detective-mode";
const OBS_CATEGORIES = ["Человек", "Место", "Транспорт", "Событие", "Объект", "Другое"];

let observations = loadObs();
let mode = localStorage.getItem(MODE_KEY) === "obs" ? "obs" : "cases";
let obsFilter = "all";

function loadObs() {
  try {
    const saved = JSON.parse(localStorage.getItem(OBS_KEY));
    if (Array.isArray(saved)) return saved;
  } catch (e) {}
  return [];
}

function saveObs() {
  try {
    localStorage.setItem(OBS_KEY, JSON.stringify(observations));
  } catch (e) {
    toast("Не хватает места в памяти. Уберите часть фото.");
  }
}

// ---------- Mode switch ----------
function setMode(next) {
  mode = next;
  localStorage.setItem(MODE_KEY, mode);
  sound.click();
  renderList();
}

function renderModes() {
  const obs = mode === "obs";
  document.querySelectorAll("[data-mode]").forEach((b) => {
    b.classList.toggle("active", b.dataset.mode === mode);
  });
  $("listTitle").textContent = obs ? "Наблюдения" : "Дела";
  $("newCaseLabel").textContent = obs ? "Новая запись" : "Новое дело";
  $("search").placeholder = obs ? "Поиск по наблюдениям" : "Поиск по делам, уликам, людям";
}

// ---------- List ----------
function obsMatches(o) {
  if (obsFilter === "important" && o.important !== "yes") return false;
  if (!["all", "important"].includes(obsFilter) && o.category !== obsFilter) return false;
  if (!query) return true;
  return [o.title, o.text, o.place, o.category]
    .join(" ")
    .toLowerCase()
    .includes(query.toLowerCase());
}

function renderObservations() {
  const week = observations.filter((o) => (Date.now() - new Date(o.date)) / 864e5 <= 7).length;
  const important = observations.filter((o) => o.important === "yes").length;
  const places = new Set(observations.map((o) => o.place).filter(Boolean)).size;

  $("summary").textContent = observations.length
    ? "Журнал наблюдений, не привязанный к делам"
    : "Записывайте всё, что заметили";

  const stats = [
    [observations.length, "Всего записей"],
    [week, "За неделю"],
    [important, "Важных"],
    [places, "Мест"]
  ];
  $("stats").innerHTML = stats
    .map(([n, label]) => `<div class="stat"><b>${n}</b><span>${label}</span></div>`)
    .join("");
  $("stats").classList.toggle("hidden", !observations.length);

  // Filters: all, important and the categories in use
  const used = [...new Set(observations.map((o) => o.category))];
  const filters = [["all", "Все"], ["important", "Важные"], ...used.map((k) => [k, k])];
  $("filters").innerHTML = filters
    .map(([key, label]) =>
      `<button class="chip ${key === obsFilter ? "active" : ""}" data-obscat="${esc(key)}">${esc(label)}</button>`)
    .join("");

  const shown = observations
    .filter(obsMatches)
    .sort((a, b) => (b.date + (b.time || "")).localeCompare(a.date + (a.time || "")));

  if (!shown.length) {
    $("cases").innerHTML = `<div class="empty">${FOLDER_ICON}${
      observations.length
        ? "Ничего не найдено."
        : "Записей пока нет. Добавьте первое наблюдение — кнопка выше."
    }</div>`;
    return;
  }

  $("cases").innerHTML = shown.map((o) => {
    const linked = cases.find((c) => c.id === o.caseId);
    return `
      <button class="card ${o.important === "yes" ? "high" : ""}" data-obs="${o.id}">
        <div class="media">
          ${o.photo ? `<div class="thumb"><img src="${o.photo}" alt=""></div>` : ""}
          <div class="media-body">
            <div class="card-head">
              <span class="mono">${fmt(o.date)}${o.time ? ", " + esc(o.time) : ""}</span>
              <span class="tag">${esc(o.category)}</span>
            </div>
            <h3>${esc(o.title)}</h3>
            ${o.text ? `<p class="clamp">${esc(o.text)}</p>` : ""}
            <div class="card-foot">
              ${o.place ? `<span>${esc(o.place)}</span>` : ""}
              ${linked ? `<span>Дело № ${pad(linked.number)}</span>` : ""}
            </div>
          </div>
        </div>
      </button>`;
  }).join("");
}

// ---------- Form ----------
function obsForm(existing, draft) {
  const caseOptions = [
    ["", "Не связано с делом"],
    ...cases.map((c) => [c.id, `№ ${pad(c.number)} — ${c.title}`])
  ];

  const fields = [
    { key: "title", label: "Что наблюдали", required: true },
    { key: "photo", label: "Фотография", type: "photo" },
    { key: "date", label: "Дата", type: "date" },
    { key: "time", label: "Время", type: "time" },
    { key: "place", label: "Место" },
    { key: "category", label: "Категория", type: "select", options: OBS_CATEGORIES },
    { key: "important", label: "Важность", type: "select", options: [["no", "Обычное"], ["yes", "Важное"]] },
    { key: "caseId", label: "Относится к делу", type: "select", options: caseOptions },
    { key: "text", label: "Подробности", type: "textarea" }
  ];

  const defaults = {
    date: today(),
    time: new Date().toTimeString().slice(0, 5),
    category: OBS_CATEGORIES[0],
    important: "no",
    caseId: ""
  };

  openForm(
    existing ? "Наблюдение" : "Новое наблюдение",
    fields,
    draft || existing || defaults,
    (data) => {
      if (existing) {
        Object.assign(existing, data);
      } else {
        observations.push({ id: uid(), ...data });
      }
      saveObs();
      renderList();
    },
    existing
      ? () => {
          observations = observations.filter((o) => o.id !== existing.id);
          saveObs();
          renderList();
        }
      : null,
    { kind: "obs", id: existing ? existing.id : null }
  );
}
