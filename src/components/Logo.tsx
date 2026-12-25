import Image from "next/image";
import { SiteLink } from "@/components/SiteLink";
import { shopInfo } from "@/lib/data";

/** The sign on the workshop wall, redrawn as a vector from the owner's photo of it. */
export function Logo() {
  return (
    <SiteLink className="sign-link" href="/" aria-label={`${shopInfo.nameCn} 首頁`}>
      <Image src="/assets/sign.svg" alt="" width={444} height={372} loading="eager" />
      {shopInfo.nameCn}
    </SiteLink>
  );
}
