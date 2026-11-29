import {describe,expect,it} from "bun:test";
import {calendarDayValue,displayCalendarDay,formatGhanaDate,formatGhanaDateTime,parseCalendarDay} from "./ghana-date";
describe("Ghana date controls",()=>{
 it("preserves calendar days and leap dates without converting to UTC",()=>{
  expect(displayCalendarDay("2028-02-29")).toBe("29-02-2028");
  expect(calendarDayValue(parseCalendarDay("2026-11-29")!)).toBe("2026-11-29");
  expect(parseCalendarDay("2026-02-29")).toBeUndefined();
  expect(displayCalendarDay("")).toBe("");
 });
 it("formats offset timestamps in Accra and handles invalid input",()=>{
  expect(formatGhanaDate("2026-11-29T00:30:00+02:00")).toBe("28-11-2026");
  expect(formatGhanaDateTime("2026-11-29T00:30:05Z",true)).toBe("29-11-2026 00:30:05");
  expect(formatGhanaDate("")).toBe("—");
 });
});
