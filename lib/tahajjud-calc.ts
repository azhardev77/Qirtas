import { CalculationMethod, Coordinates, PrayerTimes } from 'adhan';
import { isValidIsoDate } from '@/lib/dates';

export type TahajjudMethodId = 'Karachi' | 'MuslimWorldLeague' | 'UmmAlQura';

export type CityPreset = {
  id: string;
  label: string;
  latitude: number;
  longitude: number;
  timeZone: string;
  defaultMethod: TahajjudMethodId;
};

export const CITY_PRESETS: readonly CityPreset[] = [
  {
    id: 'jabalpur',
    label: 'Jabalpur',
    latitude: 23.1815,
    longitude: 79.9864,
    timeZone: 'Asia/Kolkata',
    defaultMethod: 'Karachi',
  },
  {
    id: 'mumbai',
    label: 'Mumbai',
    latitude: 19.076,
    longitude: 72.8777,
    timeZone: 'Asia/Kolkata',
    defaultMethod: 'Karachi',
  },
  {
    id: 'delhi',
    label: 'Delhi',
    latitude: 28.6139,
    longitude: 77.209,
    timeZone: 'Asia/Kolkata',
    defaultMethod: 'Karachi',
  },
  {
    id: 'hyderabad',
    label: 'Hyderabad',
    latitude: 17.385,
    longitude: 78.4867,
    timeZone: 'Asia/Kolkata',
    defaultMethod: 'Karachi',
  },
  {
    id: 'dubai',
    label: 'Dubai',
    latitude: 25.2048,
    longitude: 55.2708,
    timeZone: 'Asia/Dubai',
    defaultMethod: 'UmmAlQura',
  },
  {
    id: 'makkah',
    label: 'Makkah',
    latitude: 21.3891,
    longitude: 39.8579,
    timeZone: 'Asia/Riyadh',
    defaultMethod: 'UmmAlQura',
  },
];

export type TahajjudNightTimes = {
  date: string;
  method: TahajjudMethodId;
  maghrib: Date;
  nextFajr: Date;
  middleOfNight: Date;
  lastThirdStart: Date;
  nightDurationMinutes: number;
};

function getCalculationParams(method: TahajjudMethodId) {
  switch (method) {
    case 'Karachi':
      return CalculationMethod.Karachi();
    case 'UmmAlQura':
      return CalculationMethod.UmmAlQura();
    case 'MuslimWorldLeague':
      return CalculationMethod.MuslimWorldLeague();
  }
}

export function calculateTahajjudTimes(input: {
  latitude: number;
  longitude: number;
  isoDate: string;
  method: TahajjudMethodId;
}): TahajjudNightTimes | null {
  const { latitude, longitude, isoDate, method } = input;
  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return null;
  }
  if (!isValidIsoDate(isoDate)) return null;

  const [yStr, mStr, dStr] = isoDate.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);

  // adhan reads local year/month/date fields from Date objects
  const todayLocal = new Date(year, month - 1, day);
  const tomorrowLocal = new Date(year, month - 1, day + 1);

  const coords = new Coordinates(latitude, longitude);
  const params = getCalculationParams(method);

  const todayTimes = new PrayerTimes(coords, todayLocal, params);
  const tomorrowTimes = new PrayerTimes(coords, tomorrowLocal, params);

  const maghribMs = todayTimes.maghrib.getTime();
  const nextFajrMs = tomorrowTimes.fajr.getTime();

  if (
    !Number.isFinite(maghribMs) ||
    !Number.isFinite(nextFajrMs) ||
    nextFajrMs <= maghribMs
  ) {
    return null;
  }

  const nightDurationMs = nextFajrMs - maghribMs;
  const middleOfNight = new Date(maghribMs + nightDurationMs / 2);
  const lastThirdStart = new Date(nextFajrMs - nightDurationMs / 3);

  return {
    date: isoDate,
    method,
    maghrib: new Date(maghribMs),
    nextFajr: new Date(nextFajrMs),
    middleOfNight,
    lastThirdStart,
    nightDurationMinutes: Math.round(nightDurationMs / 60_000),
  };
}

export function formatNightTime(date: Date, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(date);
  }
}
