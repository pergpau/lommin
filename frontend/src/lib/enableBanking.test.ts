import { describe, expect, it } from "vitest";
import { httpsUrl } from "./enableBanking";
import { ValidationError } from "./validate";

describe("httpsUrl", () => {
  it("passes an https URL through", () => {
    expect(httpsUrl("https://bank.example/consent?x=1")).toBe("https://bank.example/consent?x=1");
  });
  it("rejects other schemes and garbage", () => {
    expect(() => httpsUrl("javascript:alert(1)")).toThrow(ValidationError);
    expect(() => httpsUrl("http://bank.example")).toThrow(ValidationError);
    expect(() => httpsUrl("not a url")).toThrow(ValidationError);
  });
});
