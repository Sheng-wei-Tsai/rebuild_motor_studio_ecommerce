import { TrackedLink } from "@/components/marketing/TrackedLink";
import { shopInfo } from "@/lib/data";
import { directionsUrl } from "@/lib/hours";
import { Art } from "./Art";
import { Leaf } from "./Leaf";

/** Booking: a tear-off calendar showing today. It says nothing about free slots, which the shop confirms by phone. */
function Calendar() {
  return (
    <TrackedLink className="hang hang-calendar" event="booking_click" href="/booking">
      <Art name="calendar" />
      <span className="hang-words">預約進廠</span>
      <Leaf />
    </TrackedLink>
  );
}

/** Calling: the red telephone on the wall. The handset jumps when a mouse or the keyboard comes near. */
function Telephone() {
  return (
    <TrackedLink className="hang hang-phone" event="booking_click" href={shopInfo.telHref}>
      <Art name="phone-lead" className="phone-lead" priority="low" />
      <Art name="phone-body" />
      <Art name="phone-handset" className="phone-handset" priority="low" />
      <span className="hang-words">打電話</span>
    </TrackedLink>
  );
}

/** The address as the enamel number plate beside a Taiwanese front door. Opens directions. */
function AddressPlate() {
  const [, district, road, number] = shopInfo.addressCn.match(/^(.+區)(.+巷)(\d+)號$/)!;
  return (
    <a className="plate" href={directionsUrl} target="_blank" rel="noopener noreferrer" aria-label={`${shopInfo.addressCn}，開啟地圖`}>
      <small className="plate-district">{district}</small>
      <span className="plate-road">{road}</span>
      <span className="plate-number">{number}<small>號</small></span>
    </a>
  );
}

/** What hangs under the sign: when, where, and how to call. */
export function WallThings() {
  return <div className="wall-things"><Calendar /><AddressPlate /><Telephone /></div>;
}
