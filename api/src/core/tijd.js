// Dates and times in the Netherlands, for the API's clock. Without imports, so mock data and
// resources can both use them. Ported from LVG (api/src/core/tijd.js).

/** Today's date in the Netherlands, as YYYY-MM-DD. */
export const vandaag = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam' }).format(new Date());

// The Amsterdam offset (+01:00 in winter, +02:00 in summer) at an instant.
const offsetOp = (instant) => {
  const naam = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Europe/Amsterdam',
    timeZoneName: 'longOffset',
  })
    .formatToParts(instant)
    .find((deel) => deel.type === 'timeZoneName').value;
  return naam === 'GMT' ? '+00:00' : naam.replace('GMT', '');
};

/**
 * A local date and time in the Netherlands as an ISO date-time with its own offset, so a date
 * in summer gets +02:00 and one in winter +01:00: momentOp('2026-10-22', '15:30').
 */
export const momentOp = (datum, tijd) =>
  `${datum}T${tijd}:00${offsetOp(new Date(`${datum}T${tijd}:00Z`))}`;

/** Now in the Netherlands, as an ISO date-time with the offset: 2026-12-01T13:00:00+01:00. */
export const nu = () => {
  const instant = new Date();
  const delen = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Amsterdam',
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
      .formatToParts(instant)
      .map((deel) => [deel.type, deel.value])
  );
  const tijd = `${delen.hour}:${delen.minute}:${delen.second}`;
  return `${delen.year}-${delen.month}-${delen.day}T${tijd}${offsetOp(instant)}`;
};

/** A YYYY-MM-DD date plus a number of days, as YYYY-MM-DD. */
export const plusDagen = (datum, dagen) => {
  const date = new Date(`${datum}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + dagen);
  return date.toISOString().slice(0, 10);
};
