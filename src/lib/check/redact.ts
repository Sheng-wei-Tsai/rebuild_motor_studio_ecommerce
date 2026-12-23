// Personal-data redaction for rider free text (docs/service-privacy.md).
// Unhyphenated plates look like model codes (ABC1234 vs NXC125), so a known
// Taiwan model prefix followed by a displacement or a year is left alone.

const MODEL_PREFIX = /^(NXC|GQR|LSA|LSC|LSF|LSR|LTS|GQV|GQX|GQZ|GPD|BWS|JOG|RS|SMAX|GP|VJR|KRV|KTR|RTS|RCS|LIKE|CUE|SL|SR|JET|DRG|WOO|SUI|NEX|GSR|GSX|SV|DL|SK|PX|ET|LX|GTS|GTR|LML)$/i;
const MODEL_NUMBER = /^(50|1[0-9]{2}|2[05]0|300|350|400|[1-9]50|[68]00|10[05]0|19[5-9]\d|20[0-3]\d)$/;
const NOT_A_PLATE = /^(ABS|CBS|EFI|RPM|KMH)$/i;

const PLATE = "［車牌已隱藏］";
const PHONE = "［電話已隱藏］";
const EMAIL = "［信箱已隱藏］";
const ID = "［證號已隱藏］";

/** Full-width letters, digits and dashes are typed often on Chinese keyboards. */
const halfWidth = (text: string) =>
  text
    .replace(/[０-９Ａ-Ｚａ-ｚ＋]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/(?<=[A-Za-z0-9)])\s*[－–—‐‑−]\s*(?=[A-Za-z0-9])/g, "-");

export function redactPersonal(text: string): string {
  return halfWidth(text)
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, EMAIL)
    .replace(/(?<![A-Za-z0-9])[A-Za-z][12]\d{8}(?!\d)/g, ID)
    .replace(/(?<![A-Za-z0-9])(?:\+?886[\s-]?\(?0?|\(?0)\d(?:[\s().-]*\d){7,8}(?!\d)/g, PHONE)
    .replace(/(?<!\d)(?:\d{8,}|\d{4}-\d{4}(?!\d|\s*(?:km|公里|轉|rpm)))/gi, PHONE)
    .replace(/(?<![A-Za-z0-9])([A-Za-z]{2,3})[-\s]?(\d{3,4})(?![A-Za-z0-9])/g, (all, letters: string, digits: string) =>
      MODEL_PREFIX.test(letters) && MODEL_NUMBER.test(digits) ? all : PLATE,
    )
    .replace(/(?<![A-Za-z0-9])(?:[A-Za-z]{2}\d-\d{3}|\d{3}-(?:[A-Za-z]{2}\d|\d[A-Za-z]{2}))(?![A-Za-z0-9])/g, PLATE)
    .replace(/(?<![A-Za-z0-9])\d{3,4}(?:-[A-Za-z]{2,3}|[A-Za-z]{3})(?![A-Za-z0-9])/g, (all) =>
      NOT_A_PLATE.test(all.replace(/[\d-]/g, "")) ? all : PLATE,
    );
}
