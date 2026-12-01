import {createRoot} from "react-dom/client";
import {TransferCustodyJournalPanel} from "../../src/app/admin/inventory/transfers/transfer-custody-journal";
import {TransferJournalReportPanel} from "../../src/app/admin/inventory/transfers/transfer-journal-report";
import SupplierDocuments from "../../src/app/admin/purchases/documents/page";
import type {InternalTransferRow} from "../../packages/contracts/src/internal-transfers";

// Only row.id is consumed by this isolated panel. No production session or data.
const row={id:"synthetic-transfer"} as InternalTransferRow;
const screen=new URLSearchParams(location.search).get("screen");
createRoot(document.getElementById("harness")!).render(<main className="mx-auto max-w-6xl p-3">{screen==="supplier"?<SupplierDocuments/>:screen==="report"?<TransferJournalReportPanel locations={[{id:"source",name:"Source branch"},{id:"destination",name:"Destination branch"}]}/>:<TransferCustodyJournalPanel row={row}/>}</main>);
