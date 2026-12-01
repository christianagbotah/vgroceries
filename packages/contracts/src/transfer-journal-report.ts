import {z} from "zod";
import {transferEventLineSchema} from "./transfer-event-journal";
const id=z.string().trim().min(1).max(128),day=z.iso.date(),moneyPattern=/^(0|[1-9]\d{0,18})$/;
const money=z.string().regex(moneyPattern),aggregate=z.string().regex(/^(0|[1-9]\d{0,23})$/);
const sum=(values:string[])=>values.reduce((s,v)=>s+BigInt(v),BigInt(0));
export const transferJournalReportQuerySchema=z.strictObject({from:day,to:day,sourceId:id.optional(),destinationId:id.optional()}).refine(q=>q.from<=q.to&&Date.parse(q.to)-Date.parse(q.from)<=92*86400000&&(!q.sourceId||!q.destinationId||q.sourceId!==q.destinationId));
export type TransferJournalReportQuery=z.infer<typeof transferJournalReportQuerySchema>;
const row=z.object({journalId:id,transferId:id,periodId:id,sourceId:id,destinationId:id,kind:z.enum(["original","reversal","event","event_reversal","custody","custody_reversal"]),reversalOfId:id.nullable(),postingOn:day,approvedAt:z.iso.datetime(),reference:z.string().min(1).max(128),totalMinor:money,lines:z.array(transferEventLineSchema).max(6)}).refine(r=>{
 if(!moneyPattern.test(r.totalMinor)||r.lines.some(l=>!moneyPattern.test(l.debitMinor)||!moneyPattern.test(l.creditMinor)))return false;
 const d=sum(r.lines.map(l=>l.debitMinor)),c=sum(r.lines.map(l=>l.creditMinor));
 return d===c&&d===BigInt(r.totalMinor)&&new Set(r.lines.map(l=>l.accountCode.toUpperCase())).size===r.lines.length&&r.sourceId!==r.destinationId&&new Set(r.lines.map(l=>l.role)).size===r.lines.length&&(["original","event","custody"].includes(r.kind))===(r.reversalOfId===null)&&(!["original","reversal"].includes(r.kind)||(r.lines.length<=5&&r.lines.every(l=>l.role!=="inventoryInTransit")))&&(!["custody","custody_reversal"].includes(r.kind)||(r.totalMinor==="0"?r.lines.length===0:r.lines.length===2&&r.lines.some(l=>l.role==="quarantineInventory")&&r.lines.some(l=>l.role==="destinationInventory"||l.role==="inventoryLoss")));
});
export const transferJournalReportSchema=z.object({scope:transferJournalReportQuerySchema,currency:z.literal("GHS"),items:z.array(row).max(500),debitMinor:aggregate,creditMinor:aggregate,zeroValueCount:z.number().int().nonnegative(),externalPostingCreated:z.literal(false)}).refine(r=>{
 if(!/^(0|[1-9]\d{0,23})$/.test(r.debitMinor)||!/^(0|[1-9]\d{0,23})$/.test(r.creditMinor)||r.items.some(j=>!moneyPattern.test(j.totalMinor)))return false;
 return new Set(r.items.map(j=>j.journalId)).size===r.items.length&&r.items.every(j=>j.postingOn>=r.scope.from&&j.postingOn<=r.scope.to&&(!r.scope.sourceId||j.sourceId===r.scope.sourceId)&&(!r.scope.destinationId||j.destinationId===r.scope.destinationId))&&r.debitMinor===r.creditMinor&&BigInt(r.debitMinor)===sum(r.items.map(j=>j.totalMinor))&&r.zeroValueCount===r.items.filter(j=>j.totalMinor==="0").length;
});
export type TransferJournalReport=z.infer<typeof transferJournalReportSchema>;
const headers=["journal_id","posting_on","account_code","debit_minor","credit_minor","external_reference"];
function csvCell(value:string){
 // Prevent spreadsheet formulas even for unexpected historical identifiers.
 const safe=/^[\s]*[=+\-@]/.test(value)||/^[\t\r\n]/.test(value)?"'"+value:value;
 return '"'+safe.replace(/"/g,'""')+'"';
}
function reportLines(report:TransferJournalReport){
 const verified=transferJournalReportSchema.parse(report);
 return verified.items.flatMap(j=>j.lines.map(l=>({journalId:j.journalId,postingOn:j.postingOn,accountCode:l.accountCode,debitMinor:l.debitMinor,creditMinor:l.creditMinor})));
}
export function serializeTransferJournalCsv(report:TransferJournalReport){
 return [headers.join(","),...reportLines(report).map(l=>[l.journalId,l.postingOn,l.accountCode,l.debitMinor,l.creditMinor,""].map(csvCell).join(","))].join("\r\n")+"\r\n";
}
// Strict bounded CSV parser (quoted fields, escaped quotes and CRLF accepted).
function parseCsv(text:string){
 if(text.length>1048576||text.includes("\0"))throw Error("Statement exceeds supported size or contains invalid characters");
 text=text.replace(/^\uFEFF/,"");
 const rows:string[][]=[];let row:string[]=[],field="",quoted=false,afterQuote=false;
 const endField=()=>{row.push(field);field="";afterQuote=false;if(row.length>6)throw Error("Unexpected statement columns");};
 const endRow=()=>{endField();if(row.length!==6)throw Error("Statement must have exactly six columns");rows.push(row);row=[];if(rows.length>3001)throw Error("Statement exceeds supported line count");};
 for(let i=0;i<text.length;i++){
  const c=text[i];
  if(quoted){if(c==='"'){if(text[i+1]==='"'){field+='"';i++;}else{quoted=false;afterQuote=true;}}else field+=c;}
  else if(c===","){endField();}
  else if(c==="\n"||c==="\r"){if(c==="\r"&&text[i+1]==="\n")i++;endRow();}
  else if(c==='"'){if(field||afterQuote)throw Error("Invalid CSV quotation");quoted=true;}
  else{if(afterQuote)throw Error("Unexpected characters after quoted field");field+=c;}
  if(field.length>256)throw Error("Statement field exceeds supported length");
 }
 if(quoted)throw Error("Unclosed quoted CSV field");
 if(field||row.length||afterQuote)endRow();
 if(!rows.length||rows[0].some((v,i)=>v!==headers[i]))throw Error("Statement header must match the journal export");
 return rows.slice(1);
}
const statementRow=z.object({journalId:id,postingOn:day,accountCode:z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$/),debitMinor:money,creditMinor:money,externalReference:z.string().trim().min(1).max(128).refine(s=>! /[\u0000-\u001f\u007f]/.test(s))}).refine(l=>(l.debitMinor==="0")!==(l.creditMinor==="0"));
type StatementRow=z.infer<typeof statementRow>;
const keyOf=(l:{journalId:string;accountCode:string})=>JSON.stringify([l.journalId,l.accountCode]);
export function compareTransferJournalStatement(report:TransferJournalReport,csv:string){
 const expected=reportLines(report);
 const supplied=parseCsv(csv).map(([journalId,postingOn,accountCode,debitMinor,creditMinor,externalReference])=>statementRow.parse({journalId,postingOn,accountCode,debitMinor,creditMinor,externalReference}));
 const byKey=new Map<string,StatementRow>();
 for(const l of supplied){const key=keyOf(l);if(byKey.has(key))throw Error("Duplicate statement journal/account line");byKey.set(key,l);}
 const missing:typeof expected=[],mismatch:Array<{expected:typeof expected[number];actual:StatementRow}>=[],matched:Array<{journalId:string;accountCode:string;externalReference:string}>=[];
 for(const l of expected){const k=keyOf(l),actual=byKey.get(k);if(!actual)missing.push(l);else{byKey.delete(k);if(actual.postingOn!==l.postingOn||actual.debitMinor!==l.debitMinor||actual.creditMinor!==l.creditMinor)mismatch.push({expected:l,actual});else matched.push({journalId:l.journalId,accountCode:l.accountCode,externalReference:actual.externalReference});}}
 return {matched,missing,mismatch,unexpected:[...byKey.values()],exactMatch:missing.length===0&&mismatch.length===0&&byKey.size===0,zeroValueCount:report.zeroValueCount,externalPostingCreated:false as const};
}
