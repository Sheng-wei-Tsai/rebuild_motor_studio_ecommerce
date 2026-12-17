export const roles = ["owner", "tech", "rider"] as const;
export type Role = (typeof roles)[number];
export const roleName: Record<Role, string> = {
  owner: "店主",
  tech: "技師",
  rider: "車主",
};
export function isRole(x: unknown): x is Role {
  return typeof x === "string" && (roles as readonly string[]).includes(x);
}
