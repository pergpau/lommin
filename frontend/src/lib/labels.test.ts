import { describe, expect, it } from "vitest";
import {
  applyLabelChanges,
  cleanLabels,
  collectLabels,
  normalizeLabel,
  renameLabel,
  sameLabel,
  LABEL_MAX_LENGTH,
  withoutLabel,
  withLabel,
} from "./labels";
import type { Transaction } from "./types";

function tx(labels?: string[]): Transaction {
  return {
    id: "a::1",
    accountUid: "a",
    entryReference: "1",
    bookingDate: "2026-01-01",
    transactionDate: "2026-01-01",
    amount: -100,
    currency: "NOK",
    description: "x",
    status: "BOOK",
    excludeFromCalculations: false,
    labels,
    raw: {},
  };
}

describe("normalizeLabel", () => {
  it("trims and collapses whitespace", () => {
    expect(normalizeLabel("  Ferie   2026 ")).toBe("Ferie 2026");
  });
  it("cuts at the max length", () => {
    expect(normalizeLabel("x".repeat(50))).toHaveLength(LABEL_MAX_LENGTH);
  });
  it("returns empty for blank input", () => {
    expect(normalizeLabel("   ")).toBe("");
  });
});

describe("sameLabel", () => {
  it("compares case-insensitively", () => {
    expect(sameLabel("Ærfugl", "ærfugl")).toBe(true);
    expect(sameLabel("Ferie", "Hytta")).toBe(false);
  });
});

describe("cleanLabels", () => {
  it("drops empties and case-insensitive duplicates", () => {
    expect(cleanLabels(["Ferie", " ", "ferie", "Hytta"])).toEqual(["Ferie", "Hytta"]);
  });
});

describe("collectLabels", () => {
  it("returns unique labels sorted, first spelling wins", () => {
    expect(collectLabels([tx(["Hytta", "ferie"]), tx(), tx(["Ferie", "Bil"])])).toEqual([
      "Bil",
      "ferie",
      "Hytta",
    ]);
  });
});

describe("withLabel", () => {
  it("appends a new label", () => {
    expect(withLabel(["A"], " B ")).toEqual(["A", "B"]);
  });
  it("ignores empty and duplicate labels", () => {
    expect(withLabel(["Ferie"], "  ")).toEqual(["Ferie"]);
    expect(withLabel(["Ferie"], "FERIE")).toEqual(["Ferie"]);
  });
  it("reuses the spelling of a known label", () => {
    expect(withLabel([], "ferie", ["Ferie"])).toEqual(["Ferie"]);
  });
});

describe("renameLabel", () => {
  it("renames in place", () => {
    expect(renameLabel(["A", "B", "C"], 1, "X")).toEqual(["A", "X", "C"]);
  });
  it("allows a case-only change of the same label", () => {
    expect(renameLabel(["ferie"], 0, "Ferie", ["ferie"])).toEqual(["Ferie"]);
  });
  it("removes the label when renamed to empty", () => {
    expect(renameLabel(["A", "B"], 0, " ")).toEqual(["B"]);
  });
  it("merges into an existing label on clash", () => {
    expect(renameLabel(["A", "B"], 1, "a")).toEqual(["A"]);
  });
  it("reuses the spelling of a known label", () => {
    expect(renameLabel(["X"], 0, "hytta", ["Hytta"])).toEqual(["Hytta"]);
  });
});

describe("withoutLabel", () => {
  it("removes by index", () => {
    expect(withoutLabel(["A", "B", "C"], 1)).toEqual(["A", "C"]);
  });
});

describe("applyLabelChanges", () => {
  it("removes case-insensitively and adds without duplicates", () => {
    expect(applyLabelChanges(["Ferie", "Hytta"], ["Bil", "hytta"], ["ferie"])).toEqual([
      "Hytta",
      "Bil",
    ]);
  });
  it("returns an empty list when everything is removed", () => {
    expect(applyLabelChanges(["A"], [], ["a"])).toEqual([]);
  });
});
