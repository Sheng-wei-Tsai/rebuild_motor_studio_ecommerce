import Image from "next/image";
import Link from "next/link";
import { shopInfo } from "@/lib/data";

export function Logo() {
  return (
    <Link className="logo-link" href="/" aria-label={`${shopInfo.nameCn} home`}>
      <Image src="/assets/original-logo.png" alt={shopInfo.nameCn} width={74} height={62} priority />
      <span className="logo-copy">
        <strong>{shopInfo.nameCn}</strong>
        <span>{shopInfo.nameEn}</span>
      </span>
    </Link>
  );
}
