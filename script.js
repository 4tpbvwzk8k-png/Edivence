// ---------- Form dialog ----------
function openForm(title, fields, values, onSave, onDelete, meta) {
  const form = $("form");

  const inputs = fields.map((f) => {
    const val = values[f.key] ?? "";
    let input;

    // Photo: preview, file picker and a hidden field with the image data
    if (f.type === "photo") {
      return `
        <div class="field">
          <span>${f.label}</span>
          <div class="photo-field">
            <div class="photo-preview" data-preview="${f.key}">${val ? `<img src="${val}" alt="">` : PHOTO_ICON}</div>
            <div class="photo-btns">
              <label class="btn ghost">Выбрать фото<input type="file" accept="image/*" hidden data-photo="${f.key}"></label>
              <button type="button" class="btn ghost" data-photo-clear="${f.key}">Убрать</button>
            </div>
            <input type="hidden" name="${f.key}" value="${esc(val)}">
          </div>
        </div>`;
    }

    // Several checkboxes (for example, links to people)
    if (f.type === "checks") {
      const chosen = Array.isArray(val) ? val : [];
      const boxes = f.options.map(([v, l]) => `
        <label class="check">
          <input type="checkbox" name="${f.key}" value="${esc(v)}" ${chosen.includes(v) ? "checked" : ""}>
          <span>${esc(l)}</span>
        </label>`).join("");
      return `
        <div class="field">
          <span>${f.label}</span>
          <div class="checks">${boxes || '<p class="muted" style="margin: 8px 0">Сначала добавьте людей на вкладке «Люди».</p>'}</div>
        </div>`;
    }

    if (f.type === "select") {
      const opts = f.options.map((o) => {
        const [v, l] = Array.isArray(o) ? o : [o, o];
        return `<option value="${esc(v)}" ${v === val ? "selected" : ""}>${esc(l)}</option>`;
      }).join("");
      input = `<select name="${f.key}">${opts}</select>`;
    } else if (f.type === "textarea") {
      input = `<textarea name="${f.key}" ${f.required ? "required" : ""}>${esc(val)}</textarea>`;
    } else {
      input = `<input name="${f.key}" type="${f.type || "text"}" ${f.type === "number" ? 'inputmode="numeric" min="0" max="120"' : ""} value="${esc(val)}" ${f.required ? "required" : ""}>`;
    }
    return `<label class="field"><span>${f.label}</span>${input}</label>`;
  }).join("");

  form.innerHTML = `
    <h3>${title}</h3>
    ${inputs}
    <div class="form-actions">
      ${onDelete ? '<button type="button" class="btn danger" id="formDelete">Удалить</button>' : ""}
      <span class="spacer"></span>
      <button type="button" class="btn ghost" id="formCancel">Отмена</button>
      <button type="submit" class="btn">Сохранить</button>
    </div>`;

  $("formCancel").onclick = () => {
    sound.click();
    $("dialog").close();
  };

  // Draft: if the phone closes the page while the camera is open,
  // the form is restored with everything typed so far
  form.oninput = null;
  form.onchange = null;
  if (meta) {
    const saveDraft = () => {
      const formData = new FormData(form);
      const vals = Object.fromEntries(formData.entries());
      fields.forEach((f) => {
        if (f.type === "checks") vals[f.key] = formData.getAll(f.key);
      });
      try {
        localStorage.setItem(DRAFT_KEY, JSON.stringify({ ...meta, values: vals }));
      } catch (err) {}
    };
    form.oninput = saveDraft;
    form.onchange = saveDraft;
    saveDraft();
  }

  // Photo fields
  const setPhoto = (key, url) => {
    form.elements.namedItem(key).value = url;
    form.querySelector(`[data-preview="${key}"]`).innerHTML =
      url ? `<img src="${url}" alt="">` : PHOTO_ICON;
    form.dispatchEvent(new Event("input"));
  };

  form.querySelectorAll("[data-photo]").forEach((input) => {
    input.onchange = async () => {
      if (!input.files[0]) return;
      try {
        setPhoto(input.dataset.photo, await resizeImage(input.files[0]));
        sound.click();
      } catch (err) {
        sound.error();
        toast("Не удалось загрузить фото");
      }
    };
  });

  form.querySelectorAll("[data-photo-clear]").forEach((btn) => {
    btn.onclick = () => setPhoto(btn.dataset.photoClear, "");
  });

  if (onDelete) {
    $("formDelete").onclick = () => {
      if (confirm("Удалить безвозвратно?")) {
        onDelete();
        sound.remove();
        $("dialog").close();
      }
    };
  }

  form.onsubmit = (e) => {
    e.preventDefault();
    const formData = new FormData(form);
    const data = Object.fromEntries(formData.entries());
    fields.forEach((f) => {
      if (f.type === "checks") data[f.key] = formData.getAll(f.key);
    });

    // An onSave that returns false keeps the dialog open
    if (onSave(data) === false) {
      sound.error();
      return;
    }
    save();
    sound.save();
    $("dialog").close();
  };

  sound.click();
  if (!$("dialog").open) $("dialog").showModal();
}

// ---------- Case form ----------
function caseForm(existing, draft) {
  const fields = [
    { key: "title", label: "Название", required: true },
    { key: "description", label: "Суть дела", type: "textarea" },
    { key: "location", label: "Место происшествия" },
    { key: "status", label: "Статус", type: "select", options: Object.entries(STATUSES) },
    { key: "priority", label: "Приоритет", type: "select", options: Object.entries(PRIORITIES) }
  ];
  const values = draft || existing || { status: "open", priority: "mid" };

  openForm(
    existing ? "Изменить дело" : "Новое дело",
    fields,
    values,
    (data) => {
      if (existing) {
        const wasClosed = existing.status === "closed";
        Object.assign(existing, data);
        renderCase();
        if (!wasClosed && data.status === "closed") {
          setTimeout(sound.stamp, 250);
        }
      } else {
        const c = {
          id: uid(),
          number: nextNumber(),
          created: today(),
          evidence: [],
          suspects: [],
          timeline: [],
          theories: [],
          notes: [],
          board: { nodes: [], links: [] },
          ...data
        };
        cases.push(c);
        showCase(c.id);
      }
    },
    existing
      ? () => {
          cases = cases.filter((c) => c.id !== existing.id);
          save();
          showList();
        }
      : null,
    { kind: "case", id: existing ? existing.id : null }
  );
}

// ---------- Item forms (evidence, people, timeline, theories, notes) ----------
function itemConfig(c) {
  const people = c.suspects.map((s) => [s.id, s.name]);
  const nowTime = new Date().toTimeString().slice(0, 5);

  return {
    evidence: {
      title: "Улика",
      fields: [
        { key: "name", label: "Название", required: true },
        { key: "photo", label: "Фотография", type: "photo" },
        { key: "type", label: "Категория", type: "select", options: EVIDENCE_TYPES },
        { key: "state", label: "Статус", type: "select", options: EVIDENCE_STATES },
        { key: "notes", label: "Описание", type: "textarea" },
        { key: "date", label: "Дата обнаружения", type: "date" },
        { key: "place", label: "Место обнаружения" },
        { key: "suspects", label: "Связь с подозреваемыми", type: "checks", options: people }
      ],
      defaults: { type: EVIDENCE_TYPES[0], state: EVIDENCE_STATES[0], date: today(), suspects: [] }
    },
    suspects: {
      title: "Анкета",
      fields: [
        { key: "name", label: "ФИО", required: true },
        { key: "photo", label: "Фотография", type: "photo" },
        { key: "age", label: "Возраст", type: "number" },
        { key: "job", label: "Род занятий" },
        { key: "relation", label: "Отношения с потерпевшим" },
        { key: "motive", label: "Мотив", type: "textarea" },
        { key: "alibi", label: "Алиби", type: "textarea" },
        { key: "opportunity", label: "Возможность совершить преступление", type: "select", options: OPPORTUNITIES },
        { key: "state", label: "Статус подозрения", type: "select", options: SUSPECT_STATES },
        { key: "notes", label: "Дополнительно", type: "textarea" }
      ],
      defaults: { state: SUSPECT_STATES[0], opportunity: OPPORTUNITIES[0] }
    },
    timeline: {
      title: "Событие",
      fields: [
        { key: "date", label: "Дата", type: "date" },
        { key: "time", label: "Время", type: "time" },
        { key: "text", label: "Что произошло", type: "textarea", required: true }
      ],
      defaults: { date: today(), time: nowTime }
    },
    theories: {
      title: "Версия",
      fields: [
        { key: "text", label: "Версия", type: "textarea", required: true },
        { key: "state", label: "Статус", type: "select", options: THEORY_STATES }
      ],
      defaults: { state: THEORY_STATES[0] }
    },
    notes: {
      title: "Заметка",
      fields: [
        { key: "text", label: "Текст", type: "textarea", required: true },
        { key: "date", label: "Дата", type: "date" }
      ],
      defaults: { date: today() }
    }
  };
}

function itemForm(existing, draft) {
  const c = currentCase();
  const config = itemConfig(c)[tab];

  openForm(
    config.title,
    config.fields,
    draft || existing || config.defaults,
    (data) => {
      if (existing) {
        Object.assign(existing, data);
      } else {
        c[tab].push({ id: uid(), ...data });
      }
      renderCase();
    },
    existing
      ? () => {
          c[tab] = c[tab].filter((i) => i.id !== existing.id);
          // Unlink the removed person / evidence from cards and the board
          if (tab === "suspects") {
            c.evidence.forEach((e) => {
              e.suspects = (e.suspects || []).filter((id) => id !== existing.id);
            });
            removeFromBoard(c, "suspect", existing.id);
          }
          if (tab === "evidence") removeFromBoard(c, "evidence", existing.id);
          save();
          renderCase();
        }
      : null,
    { kind: "item", caseId: c.id, tab, id: existing ? existing.id : null }
  );
}

// ---------- Report (text file) ----------
function downloadReport() {
  const c = currentCase();
  const line = "-".repeat(40);
  const out = [
    `ДЕЛО № ${pad(c.number)}: ${c.title}`,
    `Статус: ${STATUSES[c.status]}. Приоритет: ${PRIORITIES[c.priority].toLowerCase()}.`,
    `Место: ${c.location || "не указано"}. Открыто: ${fmt(c.created)}.`,
    "",
    c.description || "",
    line,
    "УЛИКИ",
    ...c.evidence.map((e) => {
      const names = (e.suspects || [])
        .map((id) => (c.suspects.find((s) => s.id === id) || {}).name)
        .filter(Boolean);
      return `- ${e.name} [${e.type}, ${e.state}] ${fmt(e.date)}, ${e.place || "место не указано"}. ${e.notes || ""}` +
        (names.length ? ` Связь: ${names.join(", ")}.` : "");
    }),
    line,
    "ЛЮДИ",
    ...c.suspects.map((s) =>
      `- ${s.name}, ${s.age ? years(+s.age) : "возраст не указан"}, ${s.job || "занятие не указано"} (${s.state}).\n` +
      `  Отношения с потерпевшим: ${s.relation || "-"}. Мотив: ${s.motive || "-"}.\n` +
      `  Алиби: ${s.alibi || "-"}. Возможность: ${s.opportunity || "-"}.`),
    line,
    "ХРОНОЛОГИЯ",
    ...sortItemsBy(c.timeline).map((t) => `- ${t.date} ${t.time || ""}: ${t.text}`),
    line,
    "ВЕРСИИ",
    ...c.theories.map((t) => `- [${t.state}] ${t.text}`),
    line,
    "ЗАМЕТКИ",
    ...c.notes.map((n) => `- ${n.date}: ${n.text}`)
  ].join("\n");

  const blob = new Blob([out], { type: "text/plain;charset=utf-8" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `delo-${pad(c.number)}.txt`;
  link.click();
  URL.revokeObjectURL(link.href);
  sound.save();
  toast("Отчёт сохранён");
}

function sortItemsBy(items) {
  return [...items].sort((a, b) =>
    (a.date + (a.time || "")).localeCompare(b.date + (b.time || "")));
}

// ---------- Events ----------
$("newCase").onclick = () => (mode === "obs" ? obsForm(null) : caseForm(null));
$("soundBtn").onclick = toggleSound;

$("back").onclick = () => {
  sound.back();
  showList();
};

$("search").oninput = (e) => {
  query = e.target.value.trim();
  renderList();
};

document.addEventListener("click", (e) => {
  const target = e.target.closest("button");
  if (!target || target.id === "soundBtn") return;

  if (target.dataset.filter) {
    sound.click();
    filter = target.dataset.filter;
    renderList();
  } else if (target.dataset.open) {
    sound.open();
    showCase(target.dataset.open);
  } else if (target.dataset.tab) {
    sound.click();
    tab = target.dataset.tab;
    renderCase();
  } else if (target.dataset.mode) {
    setMode(target.dataset.mode);
  } else if (target.dataset.obs) {
    obsForm(observations.find((o) => o.id === target.dataset.obs));
  } else if (target.dataset.obscat) {
    sound.click();
    obsFilter = target.dataset.obscat;
    renderList();
  } else if (target.dataset.evcat) {
    sound.click();
    evFilter = target.dataset.evcat;
    renderCase();
  } else if (target.id === "editCase") {
    caseForm(currentCase());
  } else if (target.id === "addItem") {
    itemForm(null);
  } else if (target.id === "report") {
    downloadReport();
  } else if (target.dataset.edit) {
    itemForm(currentCase()[tab].find((i) => i.id === target.dataset.edit));
  }
});

// Close dialog by tapping the backdrop
$("dialog").addEventListener("click", (e) => {
  if (e.target === $("dialog")) $("dialog").close();
});

// A closed dialog means the draft is no longer needed
$("dialog").addEventListener("close", () => {
  localStorage.removeItem(DRAFT_KEY);
});

// ---------- Restore the last screen and an unfinished form ----------
function restoreSession() {
  let ui = null;
  let draft = null;
  try {
    ui = JSON.parse(localStorage.getItem(UI_KEY));
    draft = JSON.parse(localStorage.getItem(DRAFT_KEY));
  } catch (e) {}

  if (ui && ui.id && cases.some((c) => c.id === ui.id)) {
    showCase(ui.id);
    if (TABS.some((t) => t.key === ui.tab)) {
      tab = ui.tab;
      renderCase();
    }
  }
  if (!draft) return;

  if (draft.kind === "obs") {
    const existing = observations.find((o) => o.id === draft.id) || null;
    if (draft.id && !existing) return;
    setMode("obs");
    obsForm(existing, draft.values);
  } else if (draft.kind === "case") {
    const existing = cases.find((c) => c.id === draft.id) || null;
    if (draft.id && !existing) return;
    caseForm(existing, draft.values);
  } else if (draft.kind === "item" && currentCase() && currentCase().id === draft.caseId) {
    tab = draft.tab;
    renderCase();
    const existing = currentCase()[tab].find((i) => i.id === draft.id) || null;
    if (draft.id && !existing) return;
    itemForm(existing, draft.values);
  }
}

// ---------- Start ----------
drawSoundIcon();
renderList();
restoreSession();

// Splash screen: shown once per session, hidden after the intro animation
const splash = $("splash");
if (splash) {
  sessionStorage.setItem("edivence-splash", "1");
  setTimeout(() => splash.classList.add("done"), 2200);
  setTimeout(() => splash.remove(), 2900);
}

// Offline mode: the service worker caches all app files
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
