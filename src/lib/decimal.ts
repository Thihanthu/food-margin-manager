/** Normalize phone keyboard digits without rounding fractional quantities. */
export function normalizeDecimal(value: string): string {
  return value
    .replace(/[၀-၉]/g, (digit) => String("၀၁၂၃၄၅၆၇၈၉".indexOf(digit)))
    .replace(/[٫,]/g, ".");
}

export function isDecimalDraft(value: string): boolean {
  return /^-?\d*(?:\.\d*)?$/.test(normalizeDecimal(value));
}
