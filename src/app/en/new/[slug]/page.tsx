import { Listing, listingMeta } from "../../Listing";
export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: Props) {
  return listingMeta("new", (await params).slug);
}
export default async function Page({ params }: Props) {
  return <Listing kind="new" id={(await params).slug} />;
}
