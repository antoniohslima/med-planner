import { describe, it, expect } from "vitest";
import {
  DAY_CUTOFF_HOUR,
  toLogicalDay,
  enumerateDays,
  weekStart,
} from "../logical-clock";

const SAO_PAULO = "America/Sao_Paulo"; // UTC−3, no DST since 2019
const MANAUS = "America/Manaus"; // UTC−4, no DST
const LISBON = "Europe/Lisbon"; // UTC+0 / UTC+1, EU DST

describe("DAY_CUTOFF_HOUR", () => {
  it("is 03:00", () => {
    expect(DAY_CUTOFF_HOUR).toBe(3);
  });
});

describe("toLogicalDay — 03:00 cutoff boundary", () => {
  // São Paulo is UTC−3, so local wall time = UTC − 3h.
  const cases: Array<[string, string, string]> = [
    // [utc instant, local wall time, expected logical day]
    ["2026-08-11T03:00:00Z", "00:00 (midnight)", "2026-08-10"],
    ["2026-08-11T05:59:00Z", "02:59", "2026-08-10"],
    ["2026-08-11T06:00:00Z", "03:00", "2026-08-11"],
    ["2026-08-11T06:01:00Z", "03:01", "2026-08-11"],
  ];

  it.each(cases)("%s (local %s) → %s", (utc, _local, expected) => {
    expect(toLogicalDay(new Date(utc), SAO_PAULO)).toBe(expected);
  });

  it("treats 02:50 Tuesday in São Paulo as Monday (the canonical rule)", () => {
    // 2026-08-11 is a Tuesday; 02:50 local = 05:50 UTC.
    expect(toLogicalDay(new Date("2026-08-11T05:50:00Z"), SAO_PAULO)).toBe(
      "2026-08-10",
    );
  });
});

describe("toLogicalDay — different timezones", () => {
  it("respects Manaus's UTC−4 offset", () => {
    // 02:30 Manaus = 06:30 UTC → before cutoff → previous day.
    expect(toLogicalDay(new Date("2026-08-11T06:30:00Z"), MANAUS)).toBe(
      "2026-08-10",
    );
    // 03:00 Manaus = 07:00 UTC → at cutoff → same day.
    expect(toLogicalDay(new Date("2026-08-11T07:00:00Z"), MANAUS)).toBe(
      "2026-08-11",
    );
  });

  it("resolves the same instant differently across zones", () => {
    // 2026-08-11T06:30:00Z is 03:30 in São Paulo but 02:30 in Manaus.
    const instant = new Date("2026-08-11T06:30:00Z");
    expect(toLogicalDay(instant, SAO_PAULO)).toBe("2026-08-11");
    expect(toLogicalDay(instant, MANAUS)).toBe("2026-08-10");
  });

  it("handles a positive-offset zone (Lisbon, UTC+0 in winter)", () => {
    // 01:00 Lisbon (winter) = 01:00 UTC → before cutoff → previous day.
    expect(toLogicalDay(new Date("2026-01-15T01:00:00Z"), LISBON)).toBe(
      "2026-01-14",
    );
  });

  it("rolls the month/year backward across a cutoff", () => {
    // 00:30 São Paulo on Jan 1 = 03:30 UTC → logical day is Dec 31.
    expect(toLogicalDay(new Date("2026-01-01T03:30:00Z"), SAO_PAULO)).toBe(
      "2025-12-31",
    );
  });
});

describe("toLogicalDay — daylight saving transitions", () => {
  // Europe/Lisbon springs forward on 2026-03-29: at 01:00 WET the clock jumps
  // to 02:00 WEST (01:00–01:59 local never occurs).
  it("is stable across the spring-forward gap", () => {
    // 00:59 UTC = 00:59 local (WET, UTC+0) → before cutoff → previous day.
    expect(toLogicalDay(new Date("2026-03-29T00:59:00Z"), LISBON)).toBe(
      "2026-03-28",
    );
    // 01:00 UTC = 02:00 local (WEST, UTC+1) → before cutoff → previous day.
    expect(toLogicalDay(new Date("2026-03-29T01:00:00Z"), LISBON)).toBe(
      "2026-03-28",
    );
    // 02:00 UTC = 03:00 local → at cutoff → same day.
    expect(toLogicalDay(new Date("2026-03-29T02:00:00Z"), LISBON)).toBe(
      "2026-03-29",
    );
  });

  // Europe/Lisbon falls back on 2026-10-25: at 02:00 WEST the clock returns to
  // 01:00 WET (01:00–01:59 local occurs twice).
  it("is stable across the fall-back overlap", () => {
    // First 01:30 local (WEST, UTC+1) = 00:30 UTC → before cutoff.
    expect(toLogicalDay(new Date("2026-10-25T00:30:00Z"), LISBON)).toBe(
      "2026-10-24",
    );
    // Second 01:30 local (WET, UTC+0) = 01:30 UTC → still before cutoff.
    expect(toLogicalDay(new Date("2026-10-25T01:30:00Z"), LISBON)).toBe(
      "2026-10-24",
    );
    // 03:00 local (WET) = 03:00 UTC → at cutoff → same day.
    expect(toLogicalDay(new Date("2026-10-25T03:00:00Z"), LISBON)).toBe(
      "2026-10-25",
    );
  });
});

describe("toLogicalDay — validation", () => {
  it("rejects an invalid Date", () => {
    expect(() => toLogicalDay(new Date("nope"), SAO_PAULO)).toThrow(TypeError);
  });

  it("rejects a non-Date instant", () => {
    // @ts-expect-error deliberately wrong type
    expect(() => toLogicalDay(1_700_000_000_000, SAO_PAULO)).toThrow(TypeError);
  });

  it("rejects an unknown timezone", () => {
    expect(() => toLogicalDay(new Date(), "Mars/Olympus_Mons")).toThrow(
      RangeError,
    );
  });
});

describe("enumerateDays", () => {
  it("is inclusive of both endpoints", () => {
    expect(enumerateDays("2026-08-10", "2026-08-13")).toEqual([
      "2026-08-10",
      "2026-08-11",
      "2026-08-12",
      "2026-08-13",
    ]);
  });

  it("returns a single day when from === to", () => {
    expect(enumerateDays("2026-08-11", "2026-08-11")).toEqual(["2026-08-11"]);
  });

  it("returns an empty array when from is after to", () => {
    expect(enumerateDays("2026-08-13", "2026-08-10")).toEqual([]);
  });

  it("crosses month boundaries", () => {
    expect(enumerateDays("2026-01-30", "2026-02-02")).toEqual([
      "2026-01-30",
      "2026-01-31",
      "2026-02-01",
      "2026-02-02",
    ]);
  });

  it("includes the leap day in 2028", () => {
    expect(enumerateDays("2028-02-28", "2028-03-01")).toEqual([
      "2028-02-28",
      "2028-02-29",
      "2028-03-01",
    ]);
  });

  it("crosses a year boundary", () => {
    expect(enumerateDays("2025-12-31", "2026-01-02")).toEqual([
      "2025-12-31",
      "2026-01-01",
      "2026-01-02",
    ]);
  });

  it("rejects malformed inputs", () => {
    expect(() => enumerateDays("2026-8-1", "2026-08-02")).toThrow(TypeError);
    expect(() => enumerateDays("2026-02-30", "2026-03-01")).toThrow(RangeError);
  });
});

describe("weekStart", () => {
  it("returns the same day for a Monday", () => {
    expect(weekStart("2026-08-10")).toBe("2026-08-10"); // Monday
  });

  it("maps every weekday to its Monday", () => {
    const expected = "2026-08-10";
    for (const day of [
      "2026-08-10", // Mon
      "2026-08-11", // Tue
      "2026-08-12", // Wed
      "2026-08-13", // Thu
      "2026-08-14", // Fri
      "2026-08-15", // Sat
      "2026-08-16", // Sun
    ]) {
      expect(weekStart(day)).toBe(expected);
    }
  });

  it("walks back into the previous month/year when needed", () => {
    // 2026-01-01 is a Thursday → its ISO week starts Monday 2025-12-29.
    expect(weekStart("2026-01-01")).toBe("2025-12-29");
  });

  it("rejects malformed input", () => {
    expect(() => weekStart("not-a-date")).toThrow(TypeError);
  });
});
