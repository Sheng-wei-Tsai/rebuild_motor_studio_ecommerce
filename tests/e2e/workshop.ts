import { expect, type APIRequestContext } from "@playwright/test";

export async function prepareShop(request: APIRequestContext, freeBays = false) {
  const path = "/api/demo/shop";
  let floor = await (await request.get(path)).json();
  for (const bay of [null, ...(freeBays ? [0, 0, 0, 1] : [])]) {
    const response = await request.post(path, {
      data: { action: bay === null ? "reset" : "finish", bay, revision: floor.revision },
    });
    expect(response.ok()).toBeTruthy();
    floor = await response.json();
  }
  expect(floor.waiting).toBe(freeBays ? 0 : 2);
  if (freeBays) expect(floor.states).toEqual(["free", "free", "demo"]);
}
