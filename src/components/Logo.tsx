import Image from "next/image";
import Link from "next/link";
import { shopInfo } from "@/lib/data";

/** The sign on the workshop wall, redrawn from the owner's photo of it. */
export function Logo() {
  return (
    <Link className="sign-link" href="/" aria-label={`${shopInfo.nameCn} 首頁`}>
      <Image src="/assets/sign.png" alt="" width={444} height={372} sizes="110px" loading="eager" />
      {shopInfo.nameCn}
    </Link>
  );
}
