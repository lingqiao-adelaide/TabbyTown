import { DAY } from '../config/day';

/** Hours that pass in one real second. */
const RATE = 24 / (DAY.minutes * 60);

/** The time of day in the game. */
export class Clock {
  /** Hours since midnight before the first day. */
  total: number;

  constructor(startHour: number) {
    this.total = startHour;
  }

  get hour(): number {
    return this.total % 24;
  }

  /** The first day is 0. */
  get day(): number {
    return Math.floor(this.total / 24);
  }

  /** For example "07:30". */
  get text(): string {
    const minutes = Math.floor(this.hour * 6) * 10;
    return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
  }

  advance(seconds: number): void {
    this.total += seconds * RATE;
  }

  set(total: unknown): void {
    if (typeof total === 'number' && Number.isFinite(total) && total >= 0 && total < 1e7) this.total = total;
  }
}

export interface SunPlace {
  /** Degrees above the horizon; negative at night. */
  height: number;
  /** Where it stands, as the angle of (x, z): it rises in the east (+X) and passes the south (+Z). */
  angle: number;
}

export function sunAt(hour: number): SunPlace {
  const { sunrise, sunset, noonHeight } = DAY;
  const long = sunset - sunrise;
  const turn = hour >= sunrise && hour <= sunset
    ? ((hour - sunrise) / long) * Math.PI
    : Math.PI + (((hour - sunset + 24) % 24) / (24 - long)) * Math.PI;
  return { height: Math.sin(turn) * noonHeight, angle: turn };
}
