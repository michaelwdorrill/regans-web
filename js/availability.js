/* Michael's availability for the "Schedule Call With Michael" calendar.
 *
 * How it works: every day in the month is bookable during `defaultHours`,
 * minus whatever is listed in `unavailable`.
 *   "YYYY-MM-DD": "all"                         -> the whole day shows "Unavailable"
 *   "YYYY-MM-DD": [["12:00","15:00"], ...]      -> those blocks are removed from the day
 *   "YYYY-MM-DD": { hours: ["13:00","22:00"] }  -> replace the default hours for that day
 * Times are 24-hour, in `timezone`; "24:00" means midnight at the end of the day.
 * Visitors pick hour-long slots that start on the hour.
 */
const WORKDAY = ['09:00', '17:00']; // weekdays Dec 1-18 (first three calendar weeks)

window.AVAILABILITY = {
  email: 'michaelwdorrill@gmail.com',
  timezone: 'America/New_York', // Eastern
  year: 2026,
  month: 12, // December

  // Never midnight to 9 AM.
  defaultHours: ['09:00', '24:00'],

  // Michael's unavailable times, given 2026-11-28.
  unavailable: {
    '2026-12-01': [['09:00', '21:00']], // Tue: before 9 pm
    '2026-12-02': [WORKDAY], // Wed
    '2026-12-03': [WORKDAY, ['18:30', '21:30']], // Thu
    '2026-12-04': [WORKDAY, ['17:00', '24:00']], // Fri: workday, then anytime after 5 pm
    '2026-12-07': [WORKDAY, ['20:00', '24:00']], // Mon
    '2026-12-08': [WORKDAY], // Tue
    '2026-12-09': [WORKDAY], // Wed
    '2026-12-10': 'all', // 10th through 14th
    '2026-12-11': 'all',
    '2026-12-12': 'all',
    '2026-12-13': 'all',
    '2026-12-14': 'all',
    '2026-12-15': [WORKDAY, ['18:00', '21:00']], // Tue
    '2026-12-16': [WORKDAY], // Wed
    '2026-12-17': [WORKDAY, ['18:30', '21:30']], // Thu
    '2026-12-18': [WORKDAY, ['19:00', '24:00']], // Fri: after 7 pm
    '2026-12-19': [['10:30', '14:30']], // Sat
    '2026-12-20': [['18:00', '24:00']], // Sun: after 6
    '2026-12-21': [['18:00', '22:00']], // Mon
    '2026-12-22': [['15:00', '24:00']], // from 3 pm on the 22nd...
    '2026-12-23': 'all', // ...through the end of the month
    '2026-12-24': 'all',
    '2026-12-25': 'all',
    '2026-12-26': 'all',
    '2026-12-27': 'all',
    '2026-12-28': 'all',
    '2026-12-29': 'all',
    '2026-12-30': 'all',
    '2026-12-31': 'all',
  },
};
