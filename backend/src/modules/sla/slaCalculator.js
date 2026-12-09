const WEEKDAY_MAP = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

function parseTimeToMinutes(hhmm) {
  const [h, m] = String(hhmm || '09:00')
    .split(':')
    .map((n) => Number.parseInt(n, 10));
  return (Number.isFinite(h) ? h : 9) * 60 + (Number.isFinite(m) ? m : 0);
}

function getZonedParts(date, timeZone) {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: timeZone || 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  const parts = {};
  for (const part of formatter.formatToParts(date)) {
    if (part.type !== 'literal') {
      parts[part.type] = part.value;
    }
  }

  const hour = Number.parseInt(parts.hour, 10) % 24;
  const minute = Number.parseInt(parts.minute, 10);
  const second = Number.parseInt(parts.second, 10);

  return {
    year: Number.parseInt(parts.year, 10),
    month: Number.parseInt(parts.month, 10),
    day: Number.parseInt(parts.day, 10),
    dateStr: `${parts.year}-${parts.month}-${parts.day}`,
    weekday: WEEKDAY_MAP[parts.weekday] ?? 0,
    minuteOfDay: hour * 60 + minute,
    second,
  };
}

function getTimeZoneOffsetMs(utcDate, timeZone) {
  const parts = getZonedParts(utcDate, timeZone);
  const asUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    Math.floor(parts.minuteOfDay / 60),
    parts.minuteOfDay % 60,
    parts.second
  );
  return asUtc - utcDate.getTime();
}

function zonedDateTimeToUtc(year, month, day, minuteOfDay, timeZone) {
  const h = Math.floor(minuteOfDay / 60);
  const m = minuteOfDay % 60;
  const approxUtc = new Date(Date.UTC(year, month - 1, day, h, m, 0));
  const offset = getTimeZoneOffsetMs(approxUtc, timeZone);
  return new Date(approxUtc.getTime() - offset);
}

function nextCalendarDay(year, month, day) {
  const d = new Date(Date.UTC(year, month - 1, day + 1, 12, 0, 0));
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
    dateStr: d.toISOString().slice(0, 10),
    weekday: d.getUTCDay(),
  };
}

function isWorkingDay(weekday, dateStr, workDaysSet, holidaysSet) {
  return workDaysSet.has(weekday) && !holidaysSet.has(dateStr);
}

/**
 * Add business (or calendar) minutes to a start Date.
 */
export function addBusinessMinutes(
  startDate,
  minutesToAdd,
  calendar,
  holidaysSet = new Set(),
  useBusinessHours = true
) {
  const start = new Date(startDate);
  const totalMinutes = Math.max(0, Math.round(minutesToAdd));

  const startMin = parseTimeToMinutes(calendar?.startTime || '09:00');
  const endMin = parseTimeToMinutes(calendar?.endTime || '18:00');
  const workDays = Array.isArray(calendar?.workDays) ? calendar.workDays : [1, 2, 3, 4, 5];

  if (!useBusinessHours || workDays.length === 0 || endMin <= startMin) {
    return new Date(start.getTime() + totalMinutes * 60_000);
  }

  const timeZone = calendar?.timezone || 'America/Sao_Paulo';
  const workDaysSet = new Set(workDays);
  let remaining = totalMinutes;

  let current = getZonedParts(start, timeZone);
  let cursorMinute = current.minuteOfDay;

  if (remaining === 0) {
    return start;
  }

  // Guard against infinite loops if all 7 days are holidays
  for (let safety = 0; safety < 3660; safety += 1) {
    if (isWorkingDay(current.weekday, current.dateStr, workDaysSet, holidaysSet)) {
      const effectiveStart = Math.max(cursorMinute, startMin);
      if (effectiveStart < endMin) {
        const availableToday = endMin - effectiveStart;
        if (remaining <= availableToday) {
          return zonedDateTimeToUtc(
            current.year,
            current.month,
            current.day,
            effectiveStart + remaining,
            timeZone
          );
        }
        remaining -= availableToday;
      }
    }

    const next = nextCalendarDay(current.year, current.month, current.day);
    current = { ...next, minuteOfDay: 0 };
    cursorMinute = 0;
  }

  return new Date(start.getTime() + totalMinutes * 60_000);
}

/**
 * Compute elapsed business (or calendar) minutes between two Dates.
 */
export function diffBusinessMinutes(
  fromDate,
  toDate,
  calendar,
  holidaysSet = new Set(),
  useBusinessHours = true
) {
  const from = new Date(fromDate);
  const to = new Date(toDate);
  if (to <= from) return 0;

  const startMin = parseTimeToMinutes(calendar?.startTime || '09:00');
  const endMin = parseTimeToMinutes(calendar?.endTime || '18:00');
  const workDays = Array.isArray(calendar?.workDays) ? calendar.workDays : [1, 2, 3, 4, 5];

  if (!useBusinessHours || workDays.length === 0 || endMin <= startMin) {
    return Math.round((to.getTime() - from.getTime()) / 60_000);
  }

  const timeZone = calendar?.timezone || 'America/Sao_Paulo';
  const workDaysSet = new Set(workDays);

  let current = getZonedParts(from, timeZone);
  const endParts = getZonedParts(to, timeZone);
  let cursorMinute = current.minuteOfDay;
  let total = 0;

  for (let safety = 0; safety < 3660; safety += 1) {
    const isSameDay = current.dateStr === endParts.dateStr;

    if (isWorkingDay(current.weekday, current.dateStr, workDaysSet, holidaysSet)) {
      const dayStart = Math.max(cursorMinute, startMin);
      const dayEnd = isSameDay ? Math.min(endParts.minuteOfDay, endMin) : endMin;
      if (dayEnd > dayStart) {
        total += dayEnd - dayStart;
      }
    }

    if (isSameDay || current.dateStr > endParts.dateStr) {
      break;
    }

    const next = nextCalendarDay(current.year, current.month, current.day);
    current = { ...next, minuteOfDay: 0 };
    cursorMinute = 0;
  }

  return total;
}

function evaluateTarget({
  dueAt,
  completedAt,
  createdAt,
  now,
  isPaused,
  isCancelled,
  calendar,
  holidaysSet,
  useBusinessHours,
  warningThresholdPct,
}) {
  if (isCancelled) {
    return { status: completedAt ? (completedAt <= dueAt ? 'MET' : 'BREACHED') : 'CANCELLED', remainingMinutes: null };
  }
  if (!dueAt) {
    return { status: 'N/A', remainingMinutes: null };
  }

  const due = new Date(dueAt);
  if (completedAt) {
    const done = new Date(completedAt);
    return {
      status: done <= due ? 'MET' : 'BREACHED',
      remainingMinutes: null,
    };
  }

  if (isPaused) {
    return { status: 'PAUSED', remainingMinutes: null };
  }

  const nowDate = new Date(now);
  if (nowDate > due) {
    const overdue = diffBusinessMinutes(due, nowDate, calendar, holidaysSet, useBusinessHours);
    return {
      status: 'BREACHED',
      remainingMinutes: -overdue,
    };
  }

  const remaining = diffBusinessMinutes(nowDate, due, calendar, holidaysSet, useBusinessHours);
  const totalBudget = Math.max(
    1,
    diffBusinessMinutes(new Date(createdAt), due, calendar, holidaysSet, useBusinessHours)
  );
  const elapsedPct = ((totalBudget - remaining) / totalBudget) * 100;

  return {
    status: elapsedPct >= warningThresholdPct ? 'AT_RISK' : 'ON_TRACK',
    remainingMinutes: remaining,
  };
}

const SEVERITY_RANK = {
  BREACHED: 5,
  AT_RISK: 4,
  PAUSED: 3,
  ON_TRACK: 2,
  MET: 1,
  CANCELLED: 0,
  'N/A': -1,
};

/**
 * Compute full SLA state for a ticket on the backend.
 */
export function computeTicketSlaState(
  ticket,
  now = new Date(),
  calendar = null,
  holidaysSet = new Set(),
  policy = {}
) {
  const warningThresholdPct = policy?.warningThresholdPct ?? 80;
  const useBusinessHours = policy?.useBusinessHours ?? true;
  const isPaused = ticket.status === 'WAITING_USER';
  const isCancelled = ticket.status === 'CANCELLED';

  const firstResponse = evaluateTarget({
    dueAt: ticket.firstResponseDueAt,
    completedAt: ticket.firstResponseAt,
    createdAt: ticket.createdAt,
    now,
    isPaused,
    isCancelled,
    calendar,
    holidaysSet,
    useBusinessHours,
    warningThresholdPct,
  });

  const resolutionCompletedAt =
    ticket.resolvedAt || (ticket.status === 'CLOSED' ? ticket.closedAt : null);

  const resolution = evaluateTarget({
    dueAt: ticket.resolutionDueAt,
    completedAt: resolutionCompletedAt,
    createdAt: ticket.createdAt,
    now,
    isPaused,
    isCancelled,
    calendar,
    holidaysSet,
    useBusinessHours,
    warningThresholdPct,
  });

  const overallStatus =
    (SEVERITY_RANK[firstResponse.status] ?? -1) >= (SEVERITY_RANK[resolution.status] ?? -1)
      ? firstResponse.status
      : resolution.status;

  return {
    overallStatus,
    firstResponseStatus: firstResponse.status,
    resolutionStatus: resolution.status,
    firstResponseRemainingMinutes: firstResponse.remainingMinutes,
    resolutionRemainingMinutes: resolution.remainingMinutes,
    isPaused,
    firstResponseAt: ticket.firstResponseAt || null,
    firstResponseDueAt: ticket.firstResponseDueAt || null,
    resolutionDueAt: ticket.resolutionDueAt || null,
    slaPausedMinutes: ticket.slaPausedMinutes ?? 0,
  };
}
