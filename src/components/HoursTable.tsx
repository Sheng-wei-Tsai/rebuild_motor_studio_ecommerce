import { HOURS } from "@/lib/hours";

export function HoursTable() {
  return (
    <table className="hours-table" aria-label="營業時間">
      <tbody>
        {HOURS.map(([day, time]) => (
          <tr key={day}><th scope="row">{day}</th><td>{time}</td></tr>
        ))}
      </tbody>
    </table>
  );
}
