/** The day a job was logged: the day itself large, as on a wall calendar. */
export function DayStamp({ date }: { date: string }) {
  const [year, month, day] = date.split("-");
  return (
    <time className="day-stamp" dateTime={date}>
      <span className="vh">{date}</span>
      <b aria-hidden="true">{+month}<i>/</i>{+day}</b>
      <small aria-hidden="true">{year}</small>
    </time>
  );
}
