import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

function files(dir:string):string[] {
 return readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?files(join(dir,e.name)):/\.(tsx?|[cm]?jsx?|html)$/.test(e.name)?[join(dir,e.name)]:[]);
}
test("no direct browser native alert, confirm or prompt in application source",()=>{
 const offenders=files("src").concat(files("public")).filter(path=>/\b(?:window|globalThis|self|top|parent|frames|document)\s*(?:(?:\?\.|\.)\s*(?:alert|confirm|prompt)\b|\[\s*["'](?:alert|confirm|prompt)["']\s*\])/.test(readFileSync(path,"utf8")));
 expect(offenders).toEqual([]);
});
test("all six former confirmation calls use the custom dialog",()=>{
 const targets=[["src/features/staff/verified-fulfilment-workspace.tsx",3],["src/features/logistics/nodes-panel.tsx",1],["src/features/logistics/lanes-panel.tsx",1],["src/features/logistics/workflows-panel.tsx",1]] as const;
 for(const [file,count] of targets){
  const text=readFileSync(file,"utf8");
  expect(text.match(/await askConfirmation\(/g)?.length).toBe(count);
  expect(text).toContain("{dialog}");
 }
});
