import { test, expect } from "bun:test";
import { readFileSync } from "node:fs";
import { reportCsvCell, serializeReportCsv } from "../src/lib/report-csv";

test("report CSV keeps spreadsheet-like product labels as text",()=>{
 for(const label of ["=1+1","+1","-1","@SUM(A1)","  =1","\t=1","\r=1","\n=1","\u0000=1"]){
  expect(reportCsvCell(label)).toBe('"\''+label+'"');
 }
 expect(reportCsvCell('Rice, "large"')).toBe('"Rice, ""large"""');
 expect(reportCsvCell("₵12.00")).toBe('"₵12.00"');
 expect(serializeReportCsv([{label:"Rice",value:"2 sold"}])).toBe('Label,Value\r\n"Rice","2 sold"');
});
test("reports use shared safe serializer and hide stale range during fetch",()=>{
 const source=readFileSync("src/app/admin/reports/page.tsx","utf8");
 expect(source).toContain("serializeReportCsv(rows)");
 expect(source).toContain('if (loading) return <LoadingState');
 expect(source).not.toContain("if (loading && !data)");
});
