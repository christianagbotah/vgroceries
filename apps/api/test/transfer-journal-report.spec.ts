import {test} from "node:test";
import assert from "node:assert/strict";
import {compareTransferJournalStatement,serializeTransferJournalCsv,transferJournalReportSchema,type TransferJournalReport} from "@variety/contracts";
const report:TransferJournalReport={scope:{from:"2026-11-01",to:"2026-11-30"},currency:"GHS",items:[{journalId:"j1",transferId:"t1",periodId:"p1",sourceId:"s",destinationId:"d",kind:"original",reversalOfId:null,postingOn:"2026-11-03",approvedAt:"2026-11-04T00:00:00.000Z",reference:"signed",totalMinor:"123",lines:[{role:"sourceInventory",accountCode:"S",debitMinor:"0",creditMinor:"123"},{role:"destinationInventory",accountCode:"D",debitMinor:"123",creditMinor:"0"}]}],debitMinor:"123",creditMinor:"123",zeroValueCount:0,externalPostingCreated:false};
const header="journal_id,posting_on,account_code,debit_minor,credit_minor,external_reference\r\n";
test("exact journal statement comparison requires actual external references",()=>{
 const csv=serializeTransferJournalCsv(report);
 assert.equal(csv,header+'"j1","2026-11-03","S","0","123",""\r\n'+'"j1","2026-11-03","D","123","0",""\r\n');
 assert.throws(()=>compareTransferJournalStatement(report,csv));
 const actual=header+'j1,2026-11-03,S,0,123,"GL, ""A"""\r\nj1,2026-11-03,D,123,0,GL-A\r\n';
 const result=compareTransferJournalStatement(report,actual);assert.equal(result.exactMatch,true);assert.equal(result.matched[0].externalReference,'GL, "A"');assert.equal(result.externalPostingCreated,false);
});
test("missing, mismatched and unexpected lines are distinct",()=>{
 const result=compareTransferJournalStatement(report,header+"j1,2026-11-04,S,0,122,REF\r\nj2,2026-11-03,X,1,0,REF2\r\n");
 assert.equal(result.exactMatch,false);assert.equal(result.missing.length,1);assert.equal(result.mismatch.length,1);assert.equal(result.unexpected.length,1);
});
test("reject duplicates, forged totals, wrong scope and malformed CSV",()=>{
 const line="j1,2026-11-03,S,0,123,REF\r\n";
 for(const csv of [header+line+line,header+'j1,2026-11-03,S,0,123,"bad',header+"j1,2026-11-03,S,0,0123,REF",header+"j1,2026-11-03,S,0,123,REF,extra"])assert.throws(()=>compareTransferJournalStatement(report,csv));
 assert.equal(transferJournalReportSchema.safeParse({...report,debitMinor:"122"}).success,false);
 assert.equal(transferJournalReportSchema.safeParse({...report,scope:{...report.scope,sourceId:"other"}}).success,false);
});

test("combined report includes in-transit event lines and preserves gross reversal history",()=>{
 const event={...report.items[0],journalId:"event-1",kind:"event" as const,lines:[{role:"sourceInventory" as const,accountCode:"S",debitMinor:"0",creditMinor:"123"},{role:"inventoryInTransit" as const,accountCode:"T",debitMinor:"123",creditMinor:"0"}]};
 const reversal={...event,journalId:"event-2",kind:"event_reversal" as const,reversalOfId:"event-1",lines:event.lines.map(l=>({...l,debitMinor:l.creditMinor,creditMinor:l.debitMinor}))};
 const combined={...report,items:[...report.items,event,reversal],debitMinor:"369",creditMinor:"369"};
 assert.equal(transferJournalReportSchema.safeParse(combined).success,true);
 assert.match(serializeTransferJournalCsv(combined),/"event-1","2026-11-03","T","123","0",""/);
 assert.equal(transferJournalReportSchema.safeParse({...combined,items:[report.items[0],{...event,kind:"original"},reversal]}).success,false);
 assert.equal(transferJournalReportSchema.safeParse({...combined,items:[report.items[0],event,{...reversal,journalId:event.journalId}]}).success,false);
});
