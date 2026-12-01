/**
 * Производственный календарь РФ 2026
 * Источник: ст. 112 ТК РФ + Постановление Правительства РФ от 24.09.2025 № 1466
 */
window.RF_CALENDAR = {
  year: 2026,
  // Нерабочие праздничные дни (ст. 112 ТК РФ)
  holidays: {
    "2026-01-01": "Новогодние каникулы",
    "2026-01-02": "Новогодние каникулы",
    "2026-01-03": "Новогодние каникулы",
    "2026-01-04": "Новогодние каникулы",
    "2026-01-05": "Новогодние каникулы",
    "2026-01-06": "Новогодние каникулы",
    "2026-01-07": "Рождество Христово",
    "2026-01-08": "Новогодние каникулы",
    "2026-02-23": "День защитника Отечества",
    "2026-03-08": "Международный женский день",
    "2026-05-01": "Праздник Весны и Труда",
    "2026-05-09": "День Победы",
    "2026-06-12": "День России",
    "2026-11-04": "День народного единства",
  },
  // Переносы выходных (ПП РФ № 1466): 3 января → 9 января, 4 января → 31 декабря
  transferredDaysOff: {
    "2026-01-09": "Перенос с 3 января",
    "2026-12-31": "Перенос с 4 января",
  },
  // Предпраздничные сокращённые дни (справочно)
  shortenedDays: ["2026-04-30", "2026-05-08", "2026-06-11", "2026-11-03"],
  monthNames: [
    "Январь", "Февраль", "Март", "Апрель", "Май", "Июнь",
    "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь",
  ],
  weekdayNames: ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"],
};

window.RF_CALENDAR.isWeekend = function (date) {
  const d = date.getDay();
  return d === 0 || d === 6;
};

window.RF_CALENDAR.toKey = function (date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

window.RF_CALENDAR.parseKey = function (key) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
};

/** Нерабочий день: выходной, праздник или перенесённый выходной */
window.RF_CALENDAR.isNonWorking = function (dateOrKey) {
  const key = typeof dateOrKey === "string" ? dateOrKey : this.toKey(dateOrKey);
  const date = typeof dateOrKey === "string" ? this.parseKey(dateOrKey) : dateOrKey;
  return (
    this.isWeekend(date) ||
    Boolean(this.holidays[key]) ||
    Boolean(this.transferredDaysOff[key])
  );
};

/** Рабочий день — расходует оплачиваемый отпуск при выборе */
window.RF_CALENDAR.isWorkingDay = function (dateOrKey) {
  return !this.isNonWorking(dateOrKey);
};

window.RF_CALENDAR.dayKind = function (dateOrKey) {
  const key = typeof dateOrKey === "string" ? dateOrKey : this.toKey(dateOrKey);
  const date = typeof dateOrKey === "string" ? this.parseKey(dateOrKey) : dateOrKey;
  if (this.holidays[key]) return "holiday";
  if (this.transferredDaysOff[key]) return "transfer";
  if (this.isWeekend(date)) return "weekend";
  return "work";
};

window.RF_CALENDAR.dayLabel = function (dateOrKey) {
  const key = typeof dateOrKey === "string" ? dateOrKey : this.toKey(dateOrKey);
  return this.holidays[key] || this.transferredDaysOff[key] || null;
};
