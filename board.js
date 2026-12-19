// ---------- Investigation board ----------
const CANVAS_W = 1400;
const CANVAS_H = 1000;

let linkMode = false;
let linkFrom = null;
let selected = null; // { type: "node" | "link", id }
let justDragged = false;

const NODE_ICONS = {
  suspect: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>',
  evidence: '<path d="M3 12V4h8l10 10-8 8L3 12z"/><circle cx="7.5" cy="8.5" r="1.2"/>',
  photo: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="11" r="2"/><path d="M21 16l-5-5-8 8"/>',
  note: '<path d="M5 4h14v12l-4 4H5z"/><path d="M15 20v-4h4"/>'
};

const KIND_LABELS = {
  suspect: "Человек",
  evidence: "Улика",
  photo: "Фото",
  note: "Заметка"
};

function icon(kind) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">${NODE_ICONS[kind]}</svg>`;
}

// ---------- Data helpers ----------
function nodeInfo(c, n) {
  if (n.kind === "suspect") {
    const s = c.suspects.find((x) => x.id === n.ref);
    return s && { title: s.name, img: s.photo };
  }
  if (n.kind === "evidence") {
    const e = c.evidence.find((x) => x.id === n.ref);
    return e && { title: e.name, img: e.photo };
  }
  return { title: n.text, img: n.img };
}

function nodeOf(c, kind, ref) {
  return c.board.nodes.find((n) => n.kind === kind && n.ref === ref);
}

function isLinked(c, a, b) {
  return c.board.links.some((l) =>
    (l.from === a && l.to === b) || (l.from === b && l.to === a));
}

// Called when a person or an evidence item is deleted
function removeFromBoard(c, kind, ref) {
  const gone = c.board.nodes.filter((n) => n.kind === kind && n.ref === ref).map((n) => n.id);
  c.board.nodes = c.board.nodes.filter((n) => !gone.includes(n.id));
  c.board.links = c.board.links.filter((l) => !gone.includes(l.from) && !gone.includes(l.to));
}

function slot(c) {
  const el = $("board");
  const step = (c.board.nodes.length % 6) * 24;
  return {
    x: (el ? el.scrollLeft : 0) / zoom + 20 + step,
    y: (el ? el.scrollTop : 0) / zoom + 20 + step
  };
}

function addNode(c, partial) {
  c.board.nodes.push({ id: uid(), ...slot(c), ...partial });
  renderCase();
}

// ---------- Rendering ----------
function renderBoard(c) {
  const old = $("board");
  const scroll = old ? [old.scrollLeft, old.scrollTop] : [0, 0];

  const nodes = c.board.nodes.map((n) => {
    const info = nodeInfo(c, n);
    if (!info) return "";
    const isSel = selected && selected.type === "node" && selected.id === n.id;
    const cls = [n.kind, isSel ? "selected" : "", linkFrom === n.id ? "linking" : ""].join(" ");
    let picture = "";
    if (info.img) {
      picture = `<img src="${info.img}" alt="" draggable="false">`;
    } else if (n.kind !== "note") {
      picture = `<div class="node-ph">${icon(n.kind)}</div>`;
    }
    return `
      <div class="node ${cls}" data-node="${n.id}" style="left: ${n.x}px; top: ${n.y}px">
        <span class="pin"></span>
        ${picture}
        <div class="node-label">${KIND_LABELS[n.kind]}</div>
        <div class="node-title">${esc(info.title)}</div>
      </div>`;
  }).join("");

  const hint = linkMode
    ? "Режим соединения: нажмите две карточки подряд, чтобы протянуть нить."
    : "Перетаскивайте карточки. Масштаб — кнопками или двумя пальцами. Нажмите на карточку или нить, чтобы выбрать её.";

  $("tabBody").innerHTML = `
    <div class="board-tools">
      <button class="btn" id="boardAdd">Добавить</button>
      <button class="btn ghost ${linkMode ? "on" : ""}" id="boardLink">${linkMode ? "Готово" : "Соединить"}</button>
      <button class="btn ghost" id="boardAuto">Связи из карточек</button>
      ${selected ? '<button class="btn danger" id="boardDelete">Убрать выбранное</button>' : ""}
    </div>
    <p class="board-hint">${hint}</p>
    <div class="board-wrap">
      <div class="board" id="board">
        <div class="board-sizer" id="sizer" style="width: ${CANVAS_W * zoom}px; height: ${CANVAS_H * zoom}px">
          <div class="board-canvas" id="canvas" style="width: ${CANVAS_W}px; height: ${CANVAS_H}px; transform: scale(${zoom})">
            <svg class="board-lines" id="lines"></svg>
            ${nodes}
          </div>
        </div>
      </div>
      <div class="zoom">
        <button class="zoom-btn" id="zoomOut" aria-label="Отдалить">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 12h14"/></svg>
        </button>
        <button class="zoom-val" id="zoomFit" aria-label="Вписать всё на экран">${Math.round(zoom * 100)}%</button>
        <button class="zoom-btn" id="zoomIn" aria-label="Приблизить">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>
        </button>
      </div>
      ${c.board.nodes.length ? "" : '<div class="board-empty">Доска пуста. Добавьте людей, улики и фото, затем соедините их нитями.</div>'}
    </div>`;

  $("board").scrollLeft = scroll[0];
  $("board").scrollTop = scroll[1];
  drawLines(c);
}

function drawLines(c) {
  const svg = $("lines");
  const canvas = $("canvas");
  if (!svg || !canvas) return;

  const pin = (id) => {
    const el = canvas.querySelector(`[data-node="${id}"]`);
    return el && { x: el.offsetLeft + el.offsetWidth / 2, y: el.offsetTop + 10 };
  };

  svg.innerHTML = c.board.links.map((l) => {
    const a = pin(l.from);
    const b = pin(l.to);
    if (!a || !b) return "";
    const sel = selected && selected.type === "link" && selected.id === l.id;
    const pts = `x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"`;
    return `<line class="thread ${sel ? "selected" : ""}" ${pts}/><line class="hit" data-link="${l.id}" ${pts}/>`;
  }).join("");
}

// ---------- Picker and forms ----------
function pickRow(attr, id, title, sub, img, kind) {
  return `
    <button type="button" class="pick" ${attr}="${id}">
      <span class="pick-img">${img ? `<img src="${img}" alt="">` : icon(kind)}</span>
      <span><b>${esc(title)}</b><small>${esc(sub)}</small></span>
    </button>`;
}

function openPicker(c) {
  const free = (kind, list) => list.filter((x) => !nodeOf(c, kind, x.id));
  const people = free("suspect", c.suspects);
  const items = free("evidence", c.evidence);
  const form = $("form");

  form.innerHTML = `
    <h3>Добавить на доску</h3>
    ${people.length ? '<div class="mono pick-group">Люди</div>' : ""}
    ${people.map((s) => pickRow("data-add-suspect", s.id, s.name, s.state, s.photo, "suspect")).join("")}
    ${items.length ? '<div class="mono pick-group">Улики</div>' : ""}
    ${items.map((e) => pickRow("data-add-evidence", e.id, e.name, e.type, e.photo, "evidence")).join("")}
    <div class="mono pick-group">Свободные карточки</div>
    <button type="button" class="pick" data-add-photo><span class="pick-img">${icon("photo")}</span><span><b>Фотография</b><small>С подписью</small></span></button>
    <button type="button" class="pick" data-add-note><span class="pick-img">${icon("note")}</span><span><b>Стикер</b><small>Короткая заметка</small></span></button>
    <div class="form-actions">
      <span class="spacer"></span>
      <button type="button" class="btn ghost" id="formCancel">Закрыть</button>
    </div>`;

  form.onsubmit = (e) => e.preventDefault();
  $("formCancel").onclick = () => $("dialog").close();

  const bind = (selector, fn) =>
    form.querySelectorAll(selector).forEach((b) => (b.onclick = () => fn(b)));
  const added = () => {
    save();
    sound.save();
    $("dialog").close();
  };

  bind("[data-add-suspect]", (b) => {
    addNode(c, { kind: "suspect", ref: b.dataset.addSuspect });
    added();
  });
  bind("[data-add-evidence]", (b) => {
    addNode(c, { kind: "evidence", ref: b.dataset.addEvidence });
    added();
  });
  bind("[data-add-photo]", () => photoNodeForm(c));
  bind("[data-add-note]", () => noteNodeForm(c));

  sound.click();
  if (!$("dialog").open) $("dialog").showModal();
}

function photoNodeForm(c) {
  openForm(
    "Фото на доску",
    [
      { key: "img", label: "Фотография", type: "photo" },
      { key: "text", label: "Подпись" }
    ],
    {},
    (data) => {
      if (!data.img) {
        toast("Сначала выберите фото");
        return false;
      }
      addNode(c, { kind: "photo", img: data.img, text: data.text });
    }
  );
}

function noteNodeForm(c) {
  openForm(
    "Стикер",
    [{ key: "text", label: "Текст", type: "textarea", required: true }],
    {},
    (data) => addNode(c, { kind: "note", text: data.text })
  );
}

// ---------- Actions ----------
function autoLinks(c) {
  let added = 0;
  c.evidence.forEach((e) => {
    const from = nodeOf(c, "evidence", e.id);
    if (!from) return;
    (e.suspects || []).forEach((sid) => {
      const to = nodeOf(c, "suspect", sid);
      if (to && !isLinked(c, from.id, to.id)) {
        c.board.links.push({ id: uid(), from: from.id, to: to.id });
        added++;
      }
    });
  });
  save();
  renderBoard(c);
  added ? sound.save() : sound.click();
  toast(added ? `Добавлено связей: ${added}` : "Новых связей нет");
}

function deleteSelected(c) {
  if (!selected) return;
  if (selected.type === "node") {
    c.board.nodes = c.board.nodes.filter((n) => n.id !== selected.id);
    c.board.links = c.board.links.filter((l) => l.from !== selected.id && l.to !== selected.id);
  } else {
    c.board.links = c.board.links.filter((l) => l.id !== selected.id);
  }
  selected = null;
  save();
  sound.remove();
  renderCase();
}

function onNodeClick(c, id) {
  if (!linkMode) {
    selected = selected && selected.id === id ? null : { type: "node", id };
    sound.click();
  } else if (!linkFrom) {
    linkFrom = id;
    sound.click();
  } else if (linkFrom !== id) {
    if (!isLinked(c, linkFrom, id)) {
      c.board.links.push({ id: uid(), from: linkFrom, to: id });
      save();
      sound.save();
      toast("Связь создана");
    }
    linkFrom = null;
  } else {
    linkFrom = null;
  }
  renderBoard(c);
}

// ---------- Events ----------
document.addEventListener("click", (e) => {
  const target = e.target.closest("button");

  // Leaving the board resets its temporary state
  if (target && (target.dataset.tab || target.dataset.open || target.id === "back")) {
    linkMode = false;
    linkFrom = null;
    selected = null;
    return;
  }

  const c = currentCase();
  if (!c || tab !== "board") return;

  if (target) {
    if (target.id === "boardAdd") openPicker(c);
    if (target.id === "boardAuto") autoLinks(c);
    if (target.id === "boardDelete") deleteSelected(c);
    if (target.id === "boardLink") {
      linkMode = !linkMode;
      linkFrom = null;
      selected = null;
      sound.click();
      renderBoard(c);
    }
    return;
  }

  const nodeEl = e.target.closest(".node");
  const hit = e.target.closest("[data-link]");

  if (nodeEl) {
    if (!justDragged) onNodeClick(c, nodeEl.dataset.node);
  } else if (hit) {
    selected = { type: "link", id: hit.dataset.link };
    sound.click();
    renderBoard(c);
  } else if (e.target.closest("#canvas") && selected) {
    selected = null;
    renderBoard(c);
  }
});

// Dragging cards
document.addEventListener("pointerdown", (e) => {
  const el = e.target.closest(".node");
  const c = currentCase();
  if (!el || !c || tab !== "board") return;

  const node = c.board.nodes.find((n) => n.id === el.dataset.node);
  if (!node) return;

  const startX = e.clientX;
  const startY = e.clientY;
  const originX = node.x;
  const originY = node.y;
  let moved = false;

  el.setPointerCapture(e.pointerId);

  const move = (ev) => {
    const rawX = ev.clientX - startX;
    const rawY = ev.clientY - startY;
    const dx = rawX / zoom;
    const dy = rawY / zoom;
    if (Math.abs(rawX) + Math.abs(rawY) > 5) {
      moved = true;
      el.classList.add("dragging");
    }
    if (!moved) return;
    node.x = Math.max(0, Math.min(CANVAS_W - el.offsetWidth, originX + dx));
    node.y = Math.max(0, Math.min(CANVAS_H - el.offsetHeight, originY + dy));
    el.style.left = node.x + "px";
    el.style.top = node.y + "px";
    drawLines(c);
  };

  const up = () => {
    el.removeEventListener("pointermove", move);
    el.removeEventListener("pointerup", up);
    el.removeEventListener("pointercancel", up);
    el.classList.remove("dragging");
    if (moved) {
      save();
      justDragged = true;
      setTimeout(() => (justDragged = false), 60);
    }
  };

  el.addEventListener("pointermove", move);
  el.addEventListener("pointerup", up);
  el.addEventListener("pointercancel", up);
});
