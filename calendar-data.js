/**
 * Производственный календарь РФ 2027
 * Источники:
 * - ст. 112 ТК РФ (нерабочие праздничные дни + перенос при совпадении с выходным)
 * - Постановление Правительства РФ от 17.09.2026 № 1187
 * Сверка: ConsultantPlus, производственный календарь 2027
 */
window.RF_CALENDAR = {
  year: 2027,
  // Нерабочие праздничные дни (ст. 112 ТК РФ)
  holidays: {
    "2027-01-01": "Новогодние каникулы",
    "2027-01-02": "Новогодние каникулы",
    "2027-01-03": "Новогодние каникулы",
    "2027-01-04": "Новогодние каникулы",
    "2027-01-05": "Новогодние каникулы",
    "2027-01-06": "Новогодние каникулы",
    "2027-01-07": "Рождество Христово",
    "2027-01-08": "Новогодние каникулы",
    "2027-02-23": "День защитника Отечества",
    "2027-03-08": "Международный женский день",
    "2027-05-01": "Праздник Весны и Труда",
    "2027-05-09": "День Победы",
    "2027-06-12": "День России",
    "2027-11-04": "День народного единства",
  },
  // Доп. нерабочие дни: ПП РФ № 1187 + ст. 112 ч. 2 (совпадение праздника с выходным)
  transferredDaysOff: {
    "2027-02-22": "Перенос с 20 февраля (ПП РФ № 1187)",
    "2027-05-03": "Перенос с 1 мая (ст. 112 ТК РФ)",
    "2027-05-10": "Перенос с 9 мая (ст. 112 ТК РФ)",
    "2027-06-14": "Перенос с 12 июня (ст. 112 ТК РФ)",
    "2027-11-05": "Перенос с 2 января (ПП РФ № 1187)",
    "2027-12-31": "Перенос с 3 января (ПП РФ № 1187)",
  },
  // Выходные, ставшие рабочими из‑за переноса (ПП РФ № 1187: 20 февраля → 22 февраля)
  workingWeekends: {
    "2027-02-20": "Рабочий день (перенос выходного на 22 февраля)",
  },
  // Предпраздничные сокращённые дни (справочно)
  shortenedDays: ["2027-02-20", "2027-04-30", "2027-06-11", "2027-11-03"],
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

/** Нерабочий праздничный день по ст. 112 ТК РФ */
window.RF_CALENDAR.isPublicHoliday = function (dateOrKey) {
  const key = typeof dateOrKey === "string" ? dateOrKey : this.toKey(dateOrKey);
  return Boolean(this.holidays[key]);
};

/** Нерабочий день: выходной, праздник или перенесённый выходной */
window.RF_CALENDAR.isNonWorking = function (dateOrKey) {
  const key = typeof dateOrKey === "string" ? dateOrKey : this.toKey(dateOrKey);
  const date = typeof dateOrKey === "string" ? this.parseKey(dateOrKey) : dateOrKey;
  if (this.workingWeekends[key]) return false;
  return (
    this.isWeekend(date) ||
    Boolean(this.holidays[key]) ||
    Boolean(this.transferredDaysOff[key])
  );
};

/** Рабочий день производственного календаря */
window.RF_CALENDAR.isWorkingDay = function (dateOrKey) {
  return !this.isNonWorking(dateOrKey);
};

/**
 * День расходует лимит 28 оплачиваемых (ст. 120 ТК РФ):
 * календарные дни отпуска, кроме нерабочих праздничных (ст. 112).
 * Выходные и переносы выходных внутри периода считаются.
 */
window.RF_CALENDAR.countsTowardPaidQuota = function (dateOrKey) {
  return !this.isPublicHoliday(dateOrKey);
};

window.RF_CALENDAR.dayKind = function (dateOrKey) {
  const key = typeof dateOrKey === "string" ? dateOrKey : this.toKey(dateOrKey);
  const date = typeof dateOrKey === "string" ? this.parseKey(dateOrKey) : dateOrKey;
  if (this.holidays[key]) return "holiday";
  if (this.transferredDaysOff[key]) return "transfer";
  if (this.workingWeekends[key]) return "work";
  if (this.isWeekend(date)) return "weekend";
  return "work";
};

window.RF_CALENDAR.dayLabel = function (dateOrKey) {
  const key = typeof dateOrKey === "string" ? dateOrKey : this.toKey(dateOrKey);
  return (
    this.holidays[key] ||
    this.transferredDaysOff[key] ||
    this.workingWeekends[key] ||
    null
  );
};
