import { describe, expect, test } from "vitest";
import { normalizeFromBridge, normalizeToBridge, wrapAsCbor } from "../src/utils/cborJson.js";

describe("cborJson helpers", () => {
  test("converts $bin wrapper to Uint8Array", () => {
    const inVal = { payload: { $bin: Buffer.from("abc").toString("base64") } };
    const out = normalizeToBridge(inVal) as { payload: Uint8Array };
    expect(Buffer.from(out.payload).toString("utf8")).toBe("abc");
  });

  test("decodes cbor binary from bridge", () => {
    const wrapped = wrapAsCbor({ a: 1, b: "x" });
    const asBridgeValue = Uint8Array.from(Buffer.from(wrapped.$bin, "base64"));
    const out = normalizeFromBridge(asBridgeValue) as { a: number; b: string };
    expect(out).toEqual({ a: 1, b: "x" });
  });
});
