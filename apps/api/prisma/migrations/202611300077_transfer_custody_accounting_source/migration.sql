-- Read-only authoritative quarantine admission allocation and custody source reconstruction.
-- No posting tables, financial commands or stock changes are introduced here.
CREATE FUNCTION transfer_quarantine_admission_evidence(disposition_id text)
RETURNS TABLE(admission_id text,admission_kind text,quarantine_account text,posting_on date,allocated_minor numeric,admission_total_minor numeric)
LANGUAGE sql STABLE AS $$
 WITH target AS (
  SELECT x.id,o."transferId" AS tid,(r."valueMinor"::numeric-r."roundingMinor"::numeric) AS nominal
  FROM "InternalTransferDispositionDecision" x JOIN "InternalTransferDispositionRequest" r ON r.id=x."requestId"
  JOIN "InternalTransferDiscrepancy" o ON o.id=r."discrepancyId"
  JOIN "InternalTransferClosure" c ON c."transferId"=o."transferId"
  WHERE x.id=disposition_id AND x.outcome='approved' AND r.kind='quarantine' AND x."quarantineLotId" IS NOT NULL
 ), candidates AS (
  SELECT j.id,'aggregate'::text AS kind,p."quarantineInventory" AS account,j."postingOn" AS posted,j.lines,t.nominal,
   (SELECT COALESCE(sum(r."valueMinor"::numeric-r."roundingMinor"::numeric),0) FROM "InternalTransferDispositionDecision" x
    JOIN "InternalTransferDispositionRequest" r ON r.id=x."requestId" JOIN "InternalTransferDiscrepancy" o ON o.id=r."discrepancyId"
    WHERE o."transferId"=t.tid AND x.outcome='approved' AND r.kind='quarantine') AS expected
  FROM target t JOIN "TransferJournalRequest" j ON j."transferId"=t.tid AND j.kind='original'
  JOIN "TransferJournalDecision" d ON d."requestId"=j.id AND d.outcome='approved'
  JOIN "TransferAccountingPeriod" p ON p.id=j."periodId"
  WHERE NOT EXISTS(SELECT 1 FROM "TransferJournalRequest" v JOIN "TransferJournalDecision" a ON a."requestId"=v.id AND a.outcome='approved' WHERE v."reversalOfId"=j.id)
  UNION ALL
  SELECT j.id,'event'::text,p."quarantineInventory",j."postingOn",j.lines,t.nominal,t.nominal
  FROM target t JOIN "TransferEventJournalRequest" j ON j."transferId"=t.tid AND j.kind='event' AND j."eventKey"='disposition:'||t.id
  JOIN "TransferEventJournalDecision" d ON d."requestId"=j.id AND d.outcome='approved'
  JOIN "TransferAccountingPeriod" p ON p.id=j."periodId"
  WHERE NOT EXISTS(SELECT 1 FROM "TransferEventJournalRequest" v JOIN "TransferEventJournalDecision" a ON a."requestId"=v.id AND a.outcome='approved' WHERE v."reversalOfId"=j.id)
 )
 SELECT j.id,j.kind,j.account,j.posted,j.nominal,j.expected
 FROM candidates j
 CROSS JOIN LATERAL (
  SELECT count(*) AS n,COALESCE(sum((line->>'debitMinor')::numeric),0) AS debit,
   COALESCE(bool_and(line->>'accountCode'=j.account AND line->>'creditMinor'='0'),true) AS valid
  FROM jsonb_array_elements(j.lines) AS l(line) WHERE line->>'role'='quarantineInventory'
 ) q
 WHERE (SELECT count(*) FROM candidates)=1 AND j.nominal>=0 AND j.expected>=j.nominal AND j.expected<=9223372036854775807
 AND q.valid AND q.debit=j.expected AND q.n=CASE WHEN j.expected=0 THEN 0 ELSE 1 END
$$;

CREATE FUNCTION transfer_custody_accounting_source(custody_decision_id text)
RETURNS TABLE(transfer_id text,disposition_id text,decision_id text,source_id text,destination_id text,
 action text,nominal_minor numeric,admitted_on date,closed_on date,resolved_on date,
 custody_requested_by text,custody_approved_by text,admission_id text,admission_kind text,quarantine_account text,admission_posting_on date,allocated_minor numeric)
LANGUAGE sql STABLE AS $$
 SELECT t.id,x.id,d.id,t."sourceId",t."destinationId",q.action,q."nominalValueMinor"::numeric,
 (x."decidedAt" AT TIME ZONE 'UTC')::date,(c."closedAt" AT TIME ZONE 'UTC')::date,(d."decidedAt" AT TIME ZONE 'UTC')::date,
 q."requestedBy",d."reviewedBy",a.admission_id,a.admission_kind,a.quarantine_account,a.posting_on,a.allocated_minor
 FROM "TransferCustodyDecision" d JOIN "TransferCustodyRequest" q ON q.id=d."requestId"
 JOIN "InternalTransferDispositionDecision" x ON x.id=q."dispositionId" AND x.id=d."approvedDispositionId"
 JOIN "InternalTransferDispositionRequest" r ON r.id=x."requestId"
 JOIN "InternalTransferDiscrepancy" o ON o.id=r."discrepancyId"
 JOIN "InternalTransferRequest" t ON t.id=o."transferId" JOIN "InternalTransferClosure" c ON c."transferId"=t.id
 CROSS JOIN LATERAL transfer_quarantine_admission_evidence(x.id) a
 WHERE d.id=custody_decision_id AND d.outcome='approved' AND x.outcome='approved' AND r.kind='quarantine'
 AND t."sourceId" IS NOT NULL AND d."receiptId" IS NOT NULL AND q.action IN ('release','dispose')
 AND (q.action='release')=(d."releaseLotId" IS NOT NULL)
 AND q."nominalValueMinor"::numeric=a.allocated_minor AND q."quantity"=r.quantity
 AND q."originalValueMinor"=r."valueMinor" AND q."requestedBy"<>d."reviewedBy"
 AND x."decidedAt"<=c."closedAt" AND c."closedAt"<=q."requestedAt" AND q."requestedAt"<=d."decidedAt"
 AND a.posting_on<=(d."decidedAt" AT TIME ZONE 'UTC')::date
$$;
