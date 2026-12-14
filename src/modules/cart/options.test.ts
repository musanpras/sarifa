import { describe, expect, it } from "vitest";
import { groupBounds, validateOptions, type OptionGroupLike } from "./options";

const size: OptionGroupLike = {
  id: "g-size",
  name: "Ukuran",
  required: true,
  minSelect: 1,
  maxSelect: 1,
  choices: [
    { id: "reg", name: "Reguler", extraPrice: 0, isAvailable: true },
    { id: "big", name: "Besar", extraPrice: 4000, isAvailable: true },
  ],
};
const topping: OptionGroupLike = {
  id: "g-top",
  name: "Topping",
  required: false,
  minSelect: 0,
  maxSelect: 2,
  choices: [
    { id: "boba", name: "Boba", extraPrice: 3000, isAvailable: true },
    { id: "jelly", name: "Jelly", extraPrice: 2000, isAvailable: true },
    { id: "keju", name: "Keju", extraPrice: 5000, isAvailable: false },
  ],
};

describe("validateOptions", () => {
  it("rejects a missing required choice", () => {
    expect(validateOptions([size, topping], [])).toMatchObject({ ok: false, code: "TOO_FEW" });
  });
  it("accepts a complete selection and sums add-on prices", () => {
    expect(validateOptions([size, topping], ["big", "boba"])).toMatchObject({ ok: true, extra: 7000 });
  });
  it("rejects too many choices", () => {
    expect(validateOptions([size], ["reg", "big"])).toMatchObject({ ok: false, code: "TOO_MANY" });
  });
  it("rejects unavailable or unknown choices", () => {
    expect(validateOptions([size, topping], ["reg", "keju"])).toMatchObject({ ok: false, code: "CHOICE_UNAVAILABLE" });
    expect(validateOptions([size], ["reg", "nope"])).toMatchObject({ ok: false, code: "UNKNOWN_CHOICE" });
  });
  it("ignores duplicate ids", () => {
    expect(validateOptions([topping], ["boba", "boba"])).toMatchObject({ ok: true, extra: 3000 });
  });
  it("enforces minSelect above one", () => {
    expect(validateOptions([{ ...topping, minSelect: 2 }], ["boba"])).toMatchObject({ ok: false, code: "TOO_FEW" });
  });
  it("treats required groups as min 1", () => {
    expect(groupBounds({ required: true, minSelect: 0, maxSelect: 1 })).toEqual({ min: 1, max: 1 });
    expect(groupBounds({ required: false, minSelect: 0, maxSelect: 0 })).toEqual({ min: 0, max: 0 });
  });
});
