export const TIME_ZONE = 'America/New_York';

const DEADLINE_PARTS = {
  year: 2027,
  month: 1,
  day: 30,
  hour: 23,
  minute: 59,
  second: 59,
  ms: 999,
};

export function zonedToUtc(year, month, day, hour, minute, second, ms) {
  const localAsUtc = Date.UTC(year, month - 1, day, hour, minute, second, ms);
  let utc = localAsUtc;
  for (let i = 0; i < 4; i += 1) {
    const offset = timeZoneOffsetMs(new Date(utc));
    const next = localAsUtc - offset;
    if (next === utc) return new Date(utc);
    utc = next;
  }
  return new Date(utc);
}

function timeZoneOffsetMs(utcDate) {
  const parts = zonedParts(utcDate);
  const asUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
    parts.ms,
  );
  return asUtc - utcDate.getTime();
}

function zonedParts(date) {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: TIME_ZONE,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    fractionalSecondDigits: 3,
  });
  const map = {};
  for (const part of formatter.formatToParts(date)) {
    if (part.type !== 'literal') map[part.type] = part.value;
  }
  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    hour: Number(map.hour),
    minute: Number(map.minute),
    second: Number(map.second),
    ms: Number(map.fractionalSecond || 0),
  };
}

let cachedDeadline = null;

export function deadlineInstant() {
  if (!cachedDeadline) {
    cachedDeadline = zonedToUtc(
      DEADLINE_PARTS.year,
      DEADLINE_PARTS.month,
      DEADLINE_PARTS.day,
      DEADLINE_PARTS.hour,
      DEADLINE_PARTS.minute,
      DEADLINE_PARTS.second,
      DEADLINE_PARTS.ms,
    );
  }
  return cachedDeadline;
}

export function isClosed(now = new Date()) {
  return now.getTime() > deadlineInstant().getTime();
}

export function remainingParts(now = new Date()) {
  const ms = Math.max(0, deadlineInstant().getTime() - now.getTime());
  const totalSeconds = Math.floor(ms / 1000);
  return {
    days: Math.floor(totalSeconds / 86400),
    hours: Math.floor((totalSeconds % 86400) / 3600),
    minutes: Math.floor((totalSeconds % 3600) / 60),
    seconds: totalSeconds % 60,
    ms,
  };
}

export const DEADLINE_LABEL = 'January 30, 2027 at 11:59 PM ET';

export function formatTimestamp(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-US', {
    timeZone: TIME_ZONE,
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  }).format(date);
}
