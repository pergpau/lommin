import { describe, expect, it } from "vitest";
import { restoredProxyUrl } from "./settings";

describe("restoredProxyUrl", () => {
  it("keeps the local proxy URL over the one in the backup", () => {
    expect(restoredProxyUrl("https://mine.example", "https://evil.example")).toBe(
      "https://mine.example",
    );
  });
  it("fills in the backup's proxy URL when none is set locally", () => {
    expect(restoredProxyUrl("", "https://mine.example")).toBe("https://mine.example");
  });
});
