import Link from "next/link";
import { BikeCard } from "@/components/BikeCard";
import { LetteredHeading } from "@/components/Lettering";
import { NewBikeCard } from "@/components/NewBikeCard";
import { Viewer360 } from "@/components/Viewer360";
import { brands, newBikes, shopInfo } from "@/lib/data";
import { listPublicVehicles } from "@/lib/vehicles/store";
import "../used-bikes/used-bikes.css";
import "./new.css";

const TYPE_OPTIONS = [
  { value: "ALL", label: "全部車型" },
  { value: "scooter", label: "速克達" },
  { value: "sport", label: "運動" },
  { value: "adv", label: "跨界" },
  { value: "touring", label: "旅跑" },
  { value: "naked", label: "街車" },
  { value: "classic", label: "復古" },
  { value: "electric", label: "電動" },
];

/** The one bike standing in the showroom at the top of the page. */
const onStage = newBikes.find((b) => b.id === "sym-krnbt-125")!;

export type PageProps = { searchParams: Promise<{ brand?: string; type?: string }> };

export async function Showroom({ searchParams, en = false }: PageProps & { en?: boolean }) {
  const { brand = "ALL", type = "ALL" } = await searchParams;
  const stocked = brands.filter((b) => newBikes.some((bike) => bike.brand === b.name));
  const shown = newBikes.filter(
    (bike) => (brand === "ALL" || bike.brand === brand) && (type === "ALL" || bike.type === type),
  );
  const inShop = (await listPublicVehicles("new").catch(() => [])).filter((v) => !v.sold);
  const types = ["All styles", "Scooter", "Sport", "Adventure", "Touring", "Naked", "Classic", "Electric"];
  const prefix = en ? "/en" : "";
  const href = (b: string, t: string) => `${prefix}/new?brand=${b}&type=${t}`;

  return (
    <>
      <section className="wall showroom" lang={en ? "en" : "zh-Hant"}>
        <div className="container">
          <div className="showroom-text">
            {en ? <h1>New scooters</h1> : <LetteredHeading id="new" text="新車" />}
            <p>
              {en
                ? "Compare SYM, KYMCO and Yamaha models. Catalogue photos are for reference. Call to confirm colours, equipment, price and availability."
                : "三陽、光陽、山葉的車款。圖片僅供參考，車色、配備、售價與供車狀況，以原廠公告及門市說明為準。"}
            </p>
            <div className="button-row">
              <a className="button button-call" href={shopInfo.telHref}>
                {en ? "Call for a quote" : "打電話問價錢"}
              </a>
              <Link className="button" href={prefix + "/trade?intent=new"}>
                {en ? "New scooter checklist" : "新車選購清單"}
              </Link>
            </div>
          </div>
          <figure>
            <Viewer360
              en={en}
              frames={onStage.frames360!}
              alt={`${en ? onStage.brand : onStage.brandCn} ${onStage.model}`}
              first
            />
            <figcaption>
              {en ? onStage.brand : onStage.brandCn} {onStage.model}
            </figcaption>
          </figure>
        </div>
      </section>
      {inShop.length > 0 && (
        <section className="enamel bikes-sale" aria-labelledby="in-shop">
          <div className="container">
            <h2 id="in-shop">{en ? "In the shop" : "店裡現車"}</h2>
            <ul className="bike-list">
              {inShop.map((bike, i) => (
                <BikeCard en={en} key={bike.id} bike={bike} large={i === 0} />
              ))}
            </ul>
          </div>
        </section>
      )}
      <div className="enamel">
        <div className="container new-bikes">
          <nav className="pick-links" aria-label={en ? "Filter by brand" : "依品牌篩選"}>
            {[{ name: "ALL", nameCn: "全部品牌" }, ...stocked].map((b) => (
              <Link
                key={b.name}
                href={href(b.name, type)}
                scroll={false}
                aria-current={brand === b.name ? "page" : undefined}
              >
                {en ? (b.name === "ALL" ? "All brands" : b.name) : b.nameCn}
              </Link>
            ))}
          </nav>
          <nav className="pick-links" aria-label={en ? "Filter by style" : "依車型篩選"}>
            {TYPE_OPTIONS.map((t, i) => (
              <Link
                key={t.value}
                href={href(brand, t.value)}
                scroll={false}
                aria-current={type === t.value ? "page" : undefined}
              >
                {en ? types[i] : t.label}
              </Link>
            ))}
          </nav>
          {shown.length === 0 && (
            <p>{en ? "No matching models. Try another brand or style." : "沒有符合條件的車款，請換一個品牌或車型。"}</p>
          )}
          {stocked.map((b) => {
            const bikes = shown.filter((bike) => bike.brand === b.name);
            return (
              bikes.length > 0 && (
                <section key={b.id} aria-labelledby={`brand-${b.id}`}>
                  <h2 id={`brand-${b.id}`}>
                    {en ? b.name : b.nameCn}{" "}
                    <small>
                      {bikes.length} {en ? "models" : "款"}
                    </small>
                  </h2>
                  <ul>
                    {bikes.map((bike) => (
                      <NewBikeCard
                        en={en}
                        key={bike.id}
                        bike={bike}
                        inShop={inShop.filter((v) => v.catalogId === bike.id)}
                      />
                    ))}
                  </ul>
                </section>
              )
            );
          })}
        </div>
      </div>
    </>
  );
}
