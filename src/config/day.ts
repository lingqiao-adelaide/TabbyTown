/** How time passes. Hours run from 0 to 24. */
export const DAY = {
  /** Real minutes for one whole day and night. */
  minutes: 30,
  sunrise: 6,
  sunset: 20,
  /** Highest sun, in degrees above the horizon. */
  noonHeight: 55,
  /** Time passes this much faster while the cat sleeps, when nobody else is playing. */
  asleep: 8,
  asleepAtNight: 24,
  /** Lamps come on when the sun is lower than this, in degrees, and are all on at the second number. */
  lamps: [7, 0],
} as const;
