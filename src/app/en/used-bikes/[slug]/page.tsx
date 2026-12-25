import { Listing, listingMeta } from "../../Listing";
export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: Props) {
  return listingMeta("used", (await params).slug);
}
export default async function Page({ params }: Props) {
  return <Listing kind="used" id={(await params).slug} />;
}
