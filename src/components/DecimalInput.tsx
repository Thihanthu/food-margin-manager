import { useEffect, useState, type InputHTMLAttributes } from "react";
import { isDecimalDraft, normalizeDecimal } from "@/lib/decimal";

type Props = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "type" | "value" | "onChange" | "step" | "min" | "max"
> & {
  value: string | number;
  onValueChange: (value: string) => void;
};

export function DecimalInput({ value, onValueChange, ...props }: Props) {
  const [text, setText] = useState(String(value));
  useEffect(() => {
    // Keep a trailing decimal point while a numeric parent receives the same value.
    setText((current) =>
      Number(normalizeDecimal(current)) === Number(value) && String(value) !== ""
        ? current
        : String(value),
    );
  }, [value]);
  return (
    <input
      {...props}
      type="text"
      inputMode="decimal"
      value={text}
      onChange={(event) => {
        const next = event.target.value;
        if (!isDecimalDraft(next)) return;
        setText(next);
        onValueChange(normalizeDecimal(next));
      }}
    />
  );
}
