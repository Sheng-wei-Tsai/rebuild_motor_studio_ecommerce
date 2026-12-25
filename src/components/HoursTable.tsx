import { HOURS } from "@/lib/hours";

export function HoursTable({ en = false }: { en?: boolean }) {
  return (
    <table className="hours-table" aria-label={en ? "Opening hours" : "營業時間"}>
      <tbody>
        {HOURS.map(([day, time], index) => (
          <tr key={day}><th scope="row">{en ? ["Mon–Fri", "Saturday", "Sunday"][index] : day}</th><td>{en && index === 2 ? "Closed" : time}</td></tr>
        ))}
      </tbody>
    </table>
  );
}
