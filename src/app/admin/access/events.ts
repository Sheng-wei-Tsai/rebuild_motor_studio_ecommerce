/** Log words in Chinese. A word without a line here is shown as it is, so nothing is ever hidden. */
const NAMES: Record<string, string> = {
  "session.sign_in": "登入",
  "session.sign_out": "登出",
  "session.end": "從名單登出手機",
  "passkey.refused": "有一次登入被拒絕",
  "passkey.added_by_setup": "用設定代碼加入手機",
  "passkey.added_by_invite": "用邀請代碼加入手機",
  "passkey.added_by_recovery": "用備用代碼加入手機",
  "passkey.disable": "停用手機",
  "code.setup": "在電腦上做了設定代碼",
  "code.invite": "做了邀請代碼",
  "code.recovery_sheet": "換了一張備用代碼",
  "code.refused": "有人輸入錯的代碼",
  "person.add": "加了一個人",
  "person.remove": "移除一個人",
  "manual.remove": "刪除手冊",
  "posting_phone.link": "做了發文手機的登入代碼",
  "posting_phone.revoke": "停用發文手機",
};
export const eventName = (event: string) => NAMES[event] ?? event;
