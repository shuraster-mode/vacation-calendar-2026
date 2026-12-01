(() => {
  const PAID_LIMIT = 28;
  const LONG_BLOCK = 14;
  const STORAGE_KEY = "vacation-planner-2027-v1";
  const cal = window.RF_CALENDAR;

  /** @type {Map<string, 'paid'|'unpaid'>} */
  const selection = new Map();

  let mode = "paid"; // paid | unpaid | erase
  let anchorKey = null;
  let dragging = false;
  let dragStartKey = null;
  let pointerMoved = false;
  let activePointerId = null;
  let previewKeys = new Set();

  const MONTH_LOWER = [
    "январь",
    "февраль",
    "март",
    "апрель",
    "май",
    "июнь",
    "июль",
    "август",
    "сентябрь",
    "октябрь",
    "ноябрь",
    "декабрь",
  ];

  const els = {
    yearGrid: document.getElementById("yearGrid"),
    paidCount: document.getElementById("paidCount"),
    paidLeft: document.getElementById("paidLeft"),
    paidLeftSub: document.getElementById("paidLeftSub"),
    unpaidCount: document.getElementById("unpaidCount"),
    calendarCount: document.getElementById("calendarCount"),
    longCheck: document.getElementById("longCheck"),
    longCheckText: document.getElementById("longCheckText"),
    selectionHint: document.getElementById("selectionHint"),
    clearAll: document.getElementById("clearAll"),
    copyExport: document.getElementById("copyExport"),
    downloadExport: document.getElementById("downloadExport"),
    exportBox: document.getElementById("exportBox"),
    exportPreview: document.getElementById("exportPreview"),
    exportStatus: document.getElementById("exportStatus"),
  };

  function rangeKeys(a, b) {
    const da = cal.parseKey(a);
    const db = cal.parseKey(b);
    const from = da <= db ? da : db;
    const to = da <= db ? db : da;
    const keys = [];
    for (let d = new Date(from); d <= to; d.setDate(d.getDate() + 1)) {
      keys.push(cal.toKey(d));
    }
    return keys;
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (!data || typeof data !== "object") return;
      selection.clear();
      for (const [k, v] of Object.entries(data)) {
        if (v === "paid" || v === "unpaid") selection.set(k, v);
      }
    } catch {
      /* ignore */
    }
  }

  function save() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(selection)));
  }

  /** Оплачиваемые дни в лимит 28: календарные минус праздники ст. 112 */
  function countPaidQuota() {
    let n = 0;
    for (const [k, kind] of selection) {
      if (kind === "paid" && cal.countsTowardPaidQuota(k)) n += 1;
    }
    return n;
  }

  function countUnpaidDays() {
    let n = 0;
    for (const [, kind] of selection) {
      if (kind === "unpaid") n += 1;
    }
    return n;
  }

  function countHolidaysInPaid() {
    let n = 0;
    for (const [k, kind] of selection) {
      if (kind === "paid" && cal.isPublicHoliday(k)) n += 1;
    }
    return n;
  }

  function longestPaidBlock() {
    const paid = [...selection.entries()]
      .filter(([, v]) => v === "paid")
      .map(([k]) => k)
      .sort();
    if (!paid.length) return { length: 0, start: null, end: null };

    let best = { length: 1, start: paid[0], end: paid[0] };
    let curStart = paid[0];
    let curLen = 1;

    for (let i = 1; i < paid.length; i++) {
      const prev = cal.parseKey(paid[i - 1]);
      const curr = cal.parseKey(paid[i]);
      const diff = (curr - prev) / 86400000;
      if (diff === 1) {
        curLen += 1;
      } else {
        if (curLen > best.length) {
          best = { length: curLen, start: curStart, end: paid[i - 1] };
        }
        curStart = paid[i];
        curLen = 1;
      }
    }
    if (curLen > best.length) {
      best = { length: curLen, start: curStart, end: paid[paid.length - 1] };
    }
    return best;
  }

  function formatRuDate(key) {
    if (!key) return "";
    return cal.parseKey(key).toLocaleDateString("ru-RU", {
      day: "numeric",
      month: "short",
    });
  }

  function flashHint(text) {
    const prev = els.selectionHint.dataset.base || els.selectionHint.textContent;
    els.selectionHint.textContent = text;
    els.selectionHint.style.color = "var(--coral)";
    clearTimeout(flashHint._t);
    flashHint._t = setTimeout(() => {
      els.selectionHint.textContent = els.selectionHint.dataset.base || prev;
      els.selectionHint.style.color = "";
    }, 4200);
  }

  /** Russian plural for день: 1 день, 2 дня, 5 дней */
  function dayWord(n) {
    const abs = Math.abs(n) % 100;
    const last = abs % 10;
    if (abs > 10 && abs < 20) return "дней";
    if (last === 1) return "день";
    if (last >= 2 && last <= 4) return "дня";
    return "дней";
  }

  /**
   * Contiguous calendar keys → lines split at month boundaries.
   * Paid: calendar span + quota days (excl. ст. 112 holidays).
   * Style: `январь - с 11 по 15 - 5 дней` or with holiday note.
   */
  function formatRangesForKind(kind) {
    const keys = [...selection.entries()]
      .filter(([, v]) => v === kind)
      .map(([k]) => k)
      .sort();
    if (!keys.length) return [];

    const lines = [];
    let runStart = keys[0];
    let runPrev = keys[0];

    const flush = (startKey, endKey) => {
      let cursor = cal.parseKey(startKey);
      const end = cal.parseKey(endKey);
      while (cursor <= end) {
        const month = cursor.getMonth();
        const year = cursor.getFullYear();
        const fromDay = cursor.getDate();
        const lastOfMonth = new Date(year, month + 1, 0);
        const segmentEnd = end < lastOfMonth ? end : lastOfMonth;
        const toDay = segmentEnd.getDate();
        const calendarCount = toDay - fromDay + 1;

        if (kind === "paid") {
          let quota = 0;
          let holidayCount = 0;
          for (
            let d = new Date(cursor);
            d <= segmentEnd;
            d.setDate(d.getDate() + 1)
          ) {
            if (cal.isPublicHoliday(d)) holidayCount += 1;
            else quota += 1;
          }
          if (holidayCount > 0) {
            lines.push(
              `${MONTH_LOWER[month]} - с ${fromDay} по ${toDay} - ${quota} ${dayWord(quota)} в лимит (${calendarCount} календарных, праздники ст. 112 не считаются)`
            );
          } else {
            lines.push(
              `${MONTH_LOWER[month]} - с ${fromDay} по ${toDay} - ${quota} ${dayWord(quota)}`
            );
          }
        } else {
          lines.push(
            `${MONTH_LOWER[month]} - с ${fromDay} по ${toDay} - ${calendarCount} ${dayWord(calendarCount)}`
          );
        }
        cursor = new Date(year, month + 1, 1);
      }
    };

    for (let i = 1; i < keys.length; i++) {
      const prev = cal.parseKey(runPrev);
      const curr = cal.parseKey(keys[i]);
      const diff = (curr - prev) / 86400000;
      if (diff === 1) {
        runPrev = keys[i];
      } else {
        flush(runStart, runPrev);
        runStart = keys[i];
        runPrev = keys[i];
      }
    }
    flush(runStart, runPrev);
    return lines;
  }

  function buildExportText() {
    const paidLines = formatRangesForKind("paid");
    const unpaidLines = formatRangesForKind("unpaid");
    if (!paidLines.length && !unpaidLines.length) return "";

    const parts = [];
    if (paidLines.length && unpaidLines.length) {
      parts.push("Оплачиваемые");
      parts.push(...paidLines);
      parts.push("");
      parts.push("Неоплачиваемые");
      parts.push(...unpaidLines);
    } else if (paidLines.length) {
      parts.push(...paidLines);
    } else {
      parts.push(...unpaidLines);
    }
    return parts.join("\n");
  }

  function refreshExportPreview() {
    const text = buildExportText();
    if (!text) {
      els.exportBox.hidden = true;
      els.exportPreview.textContent = "";
      els.copyExport.disabled = true;
      els.downloadExport.disabled = true;
      return text;
    }
    els.exportBox.hidden = false;
    els.exportPreview.textContent = text;
    els.copyExport.disabled = false;
    els.downloadExport.disabled = false;
    return text;
  }

  async function copyExportText() {
    const text = buildExportText();
    if (!text) {
      flashHint("Сначала отметьте дни отпуска.");
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      els.exportStatus.textContent = "Скопировано";
      clearTimeout(copyExportText._t);
      copyExportText._t = setTimeout(() => {
        els.exportStatus.textContent = "";
      }, 2000);
    } catch {
      // Fallback for non-secure contexts
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
      els.exportStatus.textContent = "Скопировано";
    }
  }

  function downloadExportText() {
    const text = buildExportText();
    if (!text) {
      flashHint("Сначала отметьте дни отпуска.");
      return;
    }
    const blob = new Blob([text + "\n"], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "otpusk-2027.txt";
    a.click();
    URL.revokeObjectURL(url);
    els.exportStatus.textContent = "Файл скачан";
    clearTimeout(downloadExportText._t);
    downloadExportText._t = setTimeout(() => {
      els.exportStatus.textContent = "";
    }, 2000);
  }

  function applyRange(fromKey, toKey) {
    const keys = rangeKeys(fromKey, toKey);

    if (mode === "erase") {
      keys.forEach((k) => selection.delete(k));
    } else {
      if (mode === "paid") {
        let projected = countPaidQuota();
        for (const k of keys) {
          if (selection.get(k) === "paid") continue;
          if (cal.countsTowardPaidQuota(k)) projected += 1;
        }
        if (projected > PAID_LIMIT) {
          flashHint(
            `Лимит 28 оплачиваемых календарных дней (без праздников ст. 112). Превышение на ${projected - PAID_LIMIT}. Сократите диапазон или отметьте как неоплачиваемые.`
          );
        }
      }
      keys.forEach((k) => selection.set(k, mode));
    }

    anchorKey = null;
    previewKeys = new Set();
    save();
    renderSelection();
    updateStats();
    setMode(mode);
  }

  function updateStats() {
    const paid = countPaidQuota();
    const unpaid = countUnpaidDays();
    const calendarDays = selection.size;
    const holidaysSkipped = countHolidaysInPaid();
    const left = PAID_LIMIT - paid;
    const block = longestPaidBlock();

    els.paidCount.textContent = String(paid);
    els.paidLeft.textContent = String(left);
    els.paidLeft.className =
      "stat-value" + (left < 0 ? " bad" : left <= 5 ? " warn" : "");
    els.paidLeftSub.textContent =
      left < 0
        ? `превышение на ${-left}`
        : left === 0
          ? "лимит выбран"
          : holidaysSkipped > 0
            ? `можно ещё взять · ${holidaysSkipped} праздн. вне лимита`
            : "можно ещё взять";
    els.unpaidCount.textContent = String(unpaid);
    els.calendarCount.textContent = String(calendarDays);

    const ok = block.length >= LONG_BLOCK;
    els.longCheck.classList.toggle("ok", ok);
    els.longCheck.classList.toggle("bad", !ok && paid > 0);

    if (ok) {
      els.longCheckText.innerHTML = `Длинный блок выполнен: <strong>${block.length} календарных дней</strong> (${formatRuDate(block.start)} – ${formatRuDate(block.end)}).`;
    } else if (block.length > 0) {
      els.longCheckText.innerHTML = `Пока ${block.length} дн. подряд. Нужно ещё <strong>${LONG_BLOCK - block.length}</strong>, чтобы набрать ≥ ${LONG_BLOCK} календарных дней оплачиваемого отпуска.`;
    } else {
      els.longCheckText.innerHTML = `Нужен длинный блок: минимум <strong>${LONG_BLOCK} календарных дней</strong> подряд оплачиваемого отпуска.`;
    }

    refreshExportPreview();
  }

  function buildMonth(year, month) {
    const section = document.createElement("section");
    section.className = "month";
    section.setAttribute("aria-label", cal.monthNames[month]);

    const title = document.createElement("h2");
    title.className = "month-title";
    title.textContent = cal.monthNames[month];
    section.appendChild(title);

    const weekdays = document.createElement("div");
    weekdays.className = "weekdays";
    cal.weekdayNames.forEach((w) => {
      const s = document.createElement("span");
      s.textContent = w;
      weekdays.appendChild(s);
    });
    section.appendChild(weekdays);

    const days = document.createElement("div");
    days.className = "days";

    const first = new Date(year, month, 1);
    let offset = first.getDay() - 1;
    if (offset < 0) offset = 6;

    for (let i = 0; i < offset; i++) {
      const empty = document.createElement("button");
      empty.className = "day";
      empty.disabled = true;
      empty.tabIndex = -1;
      empty.setAttribute("aria-hidden", "true");
      days.appendChild(empty);
    }

    const daysInMonth = new Date(year, month + 1, 0).getDate();
    for (let day = 1; day <= daysInMonth; day++) {
      const date = new Date(year, month, day);
      const key = cal.toKey(date);
      const kind = cal.dayKind(date);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `day ${kind}`;
      btn.dataset.key = key;
      btn.textContent = String(day);

      const label = cal.dayLabel(key);
      btn.title = label
        ? `${day} ${cal.monthNames[month]} — ${label}`
        : `${day} ${cal.monthNames[month]}`;
      btn.setAttribute("aria-label", btn.title);

      if (kind === "holiday" || kind === "transfer") {
        const mark = document.createElement("span");
        mark.className = "mark";
        mark.setAttribute("aria-hidden", "true");
        btn.appendChild(mark);
      }
      days.appendChild(btn);
    }

    section.appendChild(days);
    return section;
  }

  function renderYear() {
    const frag = document.createDocumentFragment();
    for (let month = 0; month < 12; month++) {
      frag.appendChild(buildMonth(cal.year, month));
    }
    els.yearGrid.innerHTML = "";
    els.yearGrid.appendChild(frag);
  }

  function renderSelection() {
    document.querySelectorAll(".day[data-key]").forEach((btn) => {
      const key = btn.dataset.key;
      btn.classList.remove(
        "paid",
        "unpaid",
        "anchor",
        "in-range-preview",
        "range-start",
        "range-end"
      );
      const sel = selection.get(key);
      if (sel) btn.classList.add(sel);
      if (key === anchorKey) btn.classList.add("anchor");
      if (previewKeys.has(key)) btn.classList.add("in-range-preview");
    });
  }

  function setMode(next) {
    mode = next;
    document.querySelectorAll(".mode-switch button").forEach((b) => {
      b.classList.toggle("active", b.dataset.mode === mode);
    });
    const labels = {
      paid: "Режим: оплачиваемые. Кликните начало и конец диапазона или тяните мышью.",
      unpaid: "Режим: неоплачиваемые (без лимита). Выделите диапазон.",
      erase: "Режим: стереть. Выделите дни, чтобы снять отметку отпуска.",
    };
    els.selectionHint.dataset.base = labels[mode];
    els.selectionHint.textContent = labels[mode];
    els.selectionHint.style.color = "";
  }

  function bindEvents() {
    document.querySelectorAll(".mode-switch button").forEach((b) => {
      b.addEventListener("click", () => setMode(b.dataset.mode));
    });

    els.clearAll.addEventListener("click", () => {
      selection.clear();
      anchorKey = null;
      previewKeys = new Set();
      save();
      renderSelection();
      updateStats();
      setMode(mode);
    });

    els.copyExport.addEventListener("click", () => {
      copyExportText();
    });
    els.downloadExport.addEventListener("click", () => {
      downloadExportText();
    });

    els.yearGrid.addEventListener("pointerdown", (e) => {
      const btn = e.target.closest(".day[data-key]");
      if (!btn) return;
      e.preventDefault();
      activePointerId = e.pointerId;
      try {
        btn.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }

      const key = btn.dataset.key;
      pointerMoved = false;
      dragging = true;
      dragStartKey = key;

      if (anchorKey && key !== anchorKey) {
        applyRange(anchorKey, key);
        dragging = false;
        dragStartKey = null;
        activePointerId = null;
        return;
      }

      if (anchorKey && key === anchorKey) {
        applyRange(key, key);
        dragging = false;
        dragStartKey = null;
        activePointerId = null;
        return;
      }

      anchorKey = key;
      previewKeys = new Set([key]);
      renderSelection();
      els.selectionHint.textContent =
        "Теперь выберите конец диапазона или протяните мышью.";
    });

    els.yearGrid.addEventListener("pointermove", (e) => {
      if (!dragging || e.pointerId !== activePointerId || !dragStartKey) return;
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const btn = el?.closest?.(".day[data-key]");
      if (!btn) return;
      if (btn.dataset.key !== dragStartKey) pointerMoved = true;
      previewKeys = new Set(rangeKeys(dragStartKey, btn.dataset.key));
      renderSelection();
    });

    const finish = (e) => {
      if (!dragging) return;
      if (activePointerId !== null && e.pointerId !== activePointerId) return;

      const el = document.elementFromPoint(e.clientX, e.clientY);
      const btn = el?.closest?.(".day[data-key]");
      const endKey = btn?.dataset.key || dragStartKey;
      dragging = false;
      activePointerId = null;

      if (pointerMoved && dragStartKey && endKey) {
        applyRange(dragStartKey, endKey);
      }

      dragStartKey = null;
      pointerMoved = false;
    };

    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
  }

  function init() {
    load();
    renderYear();
    renderSelection();
    updateStats();
    bindEvents();
    setMode("paid");
  }

  init();
})();
