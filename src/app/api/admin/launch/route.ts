import { forAdmin } from "@/lib/journal/admin-http";
import { launchChecks } from "@/lib/launch/checks";

export async function GET(request: Request) {
  return forAdmin(request, () => launchChecks());
}
