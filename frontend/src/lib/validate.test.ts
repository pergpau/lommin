import { describe, expect, it } from "vitest";
import {
  asArray,
  asRecord,
  isRecord,
  optNumber,
  optString,
  reqString,
  validateImportData,
  validateSyncedSettings,
  ValidationError,
} from "./validate";

describe("isRecord", () => {
  it("accepts plain objects only", () => {
    expect(isRecord({})).toBe(true);
    expect(isRecord({ a: 1 })).toBe(true);
    expect(isRecord([])).toBe(false);
    expect(isRecord(null)).toBe(false);
    expect(isRecord("x")).toBe(false);
    expect(isRecord(5)).toBe(false);
  });
});

describe("asRecord", () => {
  it("returns the record when valid", () => {
    expect(asRecord({ a: 1 }, "x")).toEqual({ a: 1 });
  });
  it("throws ValidationError on non-records", () => {
    expect(() => asRecord([], "liste")).toThrow(ValidationError);
    expect(() => asRecord(null, "null")).toThrow(/null/);
  });
});

describe("asArray", () => {
  it("returns the array when valid", () => {
    expect(asArray([1, 2], "x")).toEqual([1, 2]);
  });
  it("throws on non-arrays", () => {
    expect(() => asArray({}, "obj")).toThrow(ValidationError);
  });
});

describe("optString / optNumber", () => {
  it("returns the value or undefined", () => {
    expect(optString("a")).toBe("a");
    expect(optString(5)).toBeUndefined();
    expect(optNumber(5)).toBe(5);
    expect(optNumber(NaN)).toBeUndefined();
    expect(optNumber("5")).toBeUndefined();
  });
});

describe("reqString", () => {
  it("returns non-empty strings", () => {
    expect(reqString("a", "f")).toBe("a");
  });
  it("throws on missing/empty/wrong-type", () => {
    expect(() => reqString("", "f")).toThrow(ValidationError);
    expect(() => reqString(undefined, "f")).toThrow(/f/);
    expect(() => reqString(5, "f")).toThrow(ValidationError);
  });
});

describe("validateImportData transaction labels", () => {
  const labelsOf = (labels: unknown) =>
    validateImportData({ transactions: [{ id: "a::1", accountUid: "a", amount: 1, labels }] })
      .transactions[0].labels;

  it("keeps strings, normalizes and removes duplicates", () => {
    expect(labelsOf([" Ferie ", 5, "ferie", null, "Hytta"])).toEqual(["Ferie", "Hytta"]);
  });
  it("is undefined when missing, invalid or empty", () => {
    expect(labelsOf(undefined)).toBeUndefined();
    expect(labelsOf("Ferie")).toBeUndefined();
    expect(labelsOf(["  "])).toBeUndefined();
  });
});

describe("validateSyncedSettings", () => {
  it("accepts only known backup methods, defaulting to drive", () => {
    expect(validateSyncedSettings({ backupMethod: "file" }).backupMethod).toBe("file");
    expect(validateSyncedSettings({ backupMethod: "drive" }).backupMethod).toBe("drive");
    expect(validateSyncedSettings({ backupMethod: "evil" }).backupMethod).toBe("drive");
  });
  it("tolerates a missing proxy URL", () => {
    expect(validateSyncedSettings({}).proxyUrl).toBe("");
  });
});
