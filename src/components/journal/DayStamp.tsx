/** The day a job was logged: the day itself large, as on a wall calendar. */
export function DayStamp({ date }: { date: string }) {
  const [year, month, day] = date.split("-");
  return (
    <time className="day-stamp" dateTime={date}>
      <b>{+month}<i>/</i>{+day}</b>
      <span>{year}</span>
    </time>
  );
}
