import { Fragment } from "react";
import { addressParts } from "@/lib/address-break";

export function Address({ text }: { text: string }) {
  return (
    <span className="[overflow-wrap:anywhere] [word-break:keep-all]">
      {addressParts(text).map((part, i) => <Fragment key={i}>{i > 0 && <wbr />}{part}</Fragment>)}
    </span>
  );
}
