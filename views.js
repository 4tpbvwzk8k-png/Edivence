// ---------- Search ----------
function matches(c) {
  if (filter !== "all" && c.status !== filter) return false;
  if (!query) return true;
  const text = [
    c.title,
    c.description,
    c.location,
    ...c.evidence.map((e) => e.name + " " + e.notes),
    ...c.suspects.map((s) => s.name + " " + s.notes + " " + s.motive),
    ...c.timeline.map((t) => t.text),
    ...c.theories.map((t) => t.text),
    ...c.notes.map((n) => n.text)
  ].join(" ").toLowerCase();
  return text.includes(query.toLowerCase());
}

// ---------- Icon for empty states ----------
const FOLDER_ICON =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"><path d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V7z"/></svg>';

// ---------- Case list ----------
function renderStats() {
  const open = cases.filter((c) => c.status === "open").length;
  const closed = cases.filter((c) => c.status === "closed").length;
  const evidence = cases.reduce((sum, c) => sum + c.evidence.length, 0);

  const items = [
    [cases.length, "Всего дел"],
    [open, "В работе"],
    [closed, "Раскрыто"],
    [evidence, "Улик собрано"]
  ];
  $("stats").innerHTML = items
    .map(([n, label]) => `<div class="stat"><b>${n}</b><span>${label}</span></div>`)
    .join("");
  $("stats").classList.toggle("hidden", !cases.length);
}

function renderList() {
  renderModes();
  if (mode === "obs") return renderObservations();

  $("summary").textContent = cases.length
    ? "Все расследования в одном месте"
    : "Здесь появятся ваши расследования";
  renderStats();

  const filters = [["all", "Все"], ...Object.entries(STATUSES)];
  $("filters").innerHTML = filters
    .map(([key, label]) =>
      `<button class="chip ${key === filter ? "active" : ""}" data-filter="${key}">${label}</button>`)
    .join("");

  const order = { high: 0, mid: 1, low: 2 };
  const shown = cases
    .filter(matches)
    .sort((a, b) => order[a.priority] - order[b.priority] || b.number - a.number);

  if (!shown.length) {
    $("cases").innerHTML = `<div class="empty">${FOLDER_ICON}${
      cases.length ? "Ничего не найдено." : "Дел пока нет. Заведите первое — кнопка выше."
    }</div>`;
    return;
  }

  $("cases").innerHTML = shown.map((c) => `
    <button class="card ${c.priority}" data-open="${c.id}">
      <div class="card-head">
        <span class="mono">Дело № ${pad(c.number)}</span>
        <span class="status ${c.status}">${STATUSES[c.status]}</span>
      </div>
      <h3>${esc(c.title)}</h3>
      ${c.description ? `<p>${esc(c.description)}</p>` : ""}
      <div class="card-foot">
        <span>Улик: ${c.evidence.length}</span>
        <span>Людей: ${c.suspects.length}</span>
        <span>Приоритет: ${PRIORITIES[c.priority].toLowerCase()}</span>
        <span>${fmt(c.created)}</span>
      </div>
    </button>`).join("");
}

// ---------- Case page ----------
function renderCase() {
  const c = currentCase();
  if (!c) return showList();

  const inLab = c.evidence.filter((e) => e.state === "На экспертизе").length;
  const checking = c.theories.filter((t) => t.state === "Проверяется").length;

  $("caseHead").innerHTML = `
    ${c.status === "closed" ? '<div class="stamp">Раскрыто</div>' : ""}
    <div class="mono">Дело № ${pad(c.number)}</div>
    <h2>${esc(c.title)}</h2>
    ${c.description ? `<p>${esc(c.description)}</p>` : ""}
    <div class="card-foot" style="margin: 0">
      <span class="status ${c.status}">${STATUSES[c.status]}</span>
      <span>Приоритет: ${PRIORITIES[c.priority].toLowerCase()}</span>
      ${c.location ? `<span>${esc(c.location)}</span>` : ""}
      <span>Открыто ${fmt(c.created)}</span>
    </div>
    <div class="insights">
      <div><b>${c.evidence.length}</b>улик</div>
      <div><b>${inLab}</b>на экспертизе</div>
      <div><b>${checking}</b>версий в проверке</div>
    </div>
    <div class="actions">
      <button class="btn ghost" id="editCase">Изменить дело</button>
      <button class="btn ghost" id="report">Скачать отчёт</button>
    </div>`;

  $("tabs").innerHTML = TABS
    .map((t) =>
      `<button class="tab ${t.key === tab ? "active" : ""}" data-tab="${t.key}">${t.label} ${countOf(c, t.key)}</button>`)
    .join("");

  renderTab(c);
  saveUi();
}

function countOf(c, key) {
  return key === "board" ? c.board.nodes.length : c[key].length;
}

function years(n) {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return `${n} год`;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return `${n} года`;
  return `${n} лет`;
}

function stateClass(state) {
  if (["Проверена", "Подтверждена", "Арестован"].includes(state)) return "good";
  if (["Опровергнута", "Исключён"].includes(state)) return "bad";
  return "";
}

function renderItem(c, item) {
  if (tab === "evidence") {
    const people = (item.suspects || [])
      .map((id) => c.suspects.find((s) => s.id === id))
      .filter(Boolean);
    return `
      <button class="card item" data-edit="${item.id}">
        <div class="cover">${item.photo ? `<img src="${item.photo}" alt="">` : icon("evidence")}</div>
        <div class="card-body">
          <div class="card-head">
            <span class="tag">${esc(item.type)}</span>
            <span class="tag ${stateClass(item.state)}">${esc(item.state)}</span>
          </div>
          <h3>${esc(item.name)}</h3>
          ${item.notes ? `<p>${esc(item.notes)}</p>` : ""}
          <div class="card-foot">
            ${item.place ? `<span>${esc(item.place)}</span>` : ""}
            <span>${fmt(item.date)}</span>
          </div>
          ${people.length ? `<div class="card-foot" style="margin-top: 6px"><span>Связи: ${people.map((p) => esc(p.name)).join(", ")}</span></div>` : ""}
        </div>
      </button>`;
  }

  if (tab === "suspects") {
    const linked = c.evidence.filter((e) => (e.suspects || []).includes(item.id)).length;
    const facts = [
      ["Возраст", item.age ? years(+item.age) : ""],
      ["Род занятий", item.job],
      ["Отношения с потерпевшим", item.relation],
      ["Мотив", item.motive],
      ["Алиби", item.alibi],
      ["Возможность", item.opportunity]
    ].filter((f) => f[1]);

    return `
      <button class="card" data-edit="${item.id}">
        <div class="media">
          <div class="avatar">${item.photo ? `<img src="${item.photo}" alt="">` : icon("suspect")}</div>
          <div class="media-body">
            <div class="card-head">
              <h3>${esc(item.name)}</h3>
              <span class="tag ${stateClass(item.state)}">${esc(item.state)}</span>
            </div>
            <div class="card-foot" style="margin: 0"><span>Связанных улик: ${linked}</span></div>
          </div>
        </div>
        ${facts.length ? `<div class="facts">${facts.map((f) => `<div class="fact"><span>${f[0]}</span>${esc(f[1])}</div>`).join("")}</div>` : ""}
        ${item.notes ? `<p style="margin-top: 12px">${esc(item.notes)}</p>` : ""}
      </button>`;
  }

  if (tab === "timeline") {
    return `
      <button class="card" data-edit="${item.id}">
        <div class="mono">${fmt(item.date)}${item.time ? ", " + esc(item.time) : ""}</div>
        <p style="color: var(--ink); margin-top: 4px">${esc(item.text)}</p>
      </button>`;
  }

  if (tab === "theories") {
    return `
      <button class="card" data-edit="${item.id}">
        <div class="card-head">
          <p class="${item.state === "Опровергнута" ? "refuted" : ""}" style="color: var(--ink)">${esc(item.text)}</p>
          <span class="tag ${stateClass(item.state)}">${esc(item.state)}</span>
        </div>
      </button>`;
  }

  return `
    <button class="card" data-edit="${item.id}">
      <p style="color: var(--ink)">${esc(item.text)}</p>
      <div class="card-foot"><span>${fmt(item.date)}</span></div>
    </button>`;
}

function sortItems(items) {
  if (tab === "timeline") {
    return [...items].sort((a, b) =>
      (a.date + (a.time || "")).localeCompare(b.date + (b.time || "")));
  }
  if (tab === "notes") return [...items].reverse();
  return items;
}

let evFilter = "all";

function renderTab(c) {
  if (tab === "board") return renderBoard(c);

  const labels = {
    evidence: ["Добавить улику", "Улик пока нет. Всё начинается с одной детали."],
    suspects: ["Добавить человека", "Круг подозреваемых и свидетелей пуст."],
    timeline: ["Добавить событие", "Восстановите ход событий по минутам."],
    theories: ["Добавить версию", "Запишите первую версию и проверьте её."],
    notes: ["Добавить заметку", "Заметок пока нет."]
  };
  const [addLabel, emptyText] = labels[tab];
  let items = sortItems(c[tab]);
  let chips = "";

  // Evidence catalog: filter by category
  if (tab === "evidence") {
    const cats = [...new Set(c.evidence.map((e) => e.type))];
    if (evFilter !== "all" && !cats.includes(evFilter)) evFilter = "all";
    if (cats.length > 1) {
      chips = `<div class="chips cat-chips">${["all", ...cats]
        .map((k) => `<button class="chip ${k === evFilter ? "active" : ""}" data-evcat="${esc(k)}">${k === "all" ? "Все" : esc(k)}</button>`)
        .join("")}</div>`;
    }
    if (evFilter !== "all") items = items.filter((e) => e.type === evFilter);
  }

  const rows = items.map((item) => renderItem(c, item)).join("");
  const cls = { timeline: "list timeline", evidence: "list catalog" }[tab] || "list";

  $("tabBody").innerHTML = `
    <div class="section-bar">
      <span class="mono">${TABS.find((t) => t.key === tab).label}</span>
      <button class="btn" id="addItem">${addLabel}</button>
    </div>
    ${chips}
    <div class="${cls}">${rows || `<div class="empty">${FOLDER_ICON}${emptyText}</div>`}</div>`;
}

// ---------- Views ----------
function showList() {
  currentId = null;
  $("caseView").classList.add("hidden");
  $("listView").classList.remove("hidden");
  renderList();
  saveUi();
  window.scrollTo(0, 0);
}

function showCase(id) {
  currentId = id;
  tab = "evidence";
  $("listView").classList.add("hidden");
  $("caseView").classList.remove("hidden");
  renderCase();
  window.scrollTo(0, 0);
}
