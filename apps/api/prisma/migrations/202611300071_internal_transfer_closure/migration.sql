-- Independent reconciliation evidence; preserve original dispatch state and financial history.
CREATE TABLE "InternalTransferClosure" (
 "id" TEXT PRIMARY KEY,
 "transferId" TEXT NOT NULL UNIQUE REFERENCES "InternalTransferRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "closedBy" TEXT NOT NULL,
 "requestKey" TEXT NOT NULL CHECK(length("requestKey") BETWEEN 8 AND 128),
 "requestHash" TEXT NOT NULL,
 "closeReference" TEXT NOT NULL CHECK(length(trim("closeReference")) BETWEEN 1 AND 128),
 "reviewNote" TEXT NOT NULL CHECK(length(trim("reviewNote")) BETWEEN 8 AND 500),
 "acceptedValueMinor" BIGINT NOT NULL CHECK("acceptedValueMinor">=0),
 "receiptCount" INTEGER NOT NULL CHECK("receiptCount">0),
 "closedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE FUNCTION verify_internal_transfer_closure() RETURNS trigger AS $$
DECLARE expected_value bigint; actual_receipts integer;
BEGIN
 PERFORM id FROM "InternalTransferRequest" WHERE id=NEW."transferId" FOR UPDATE;
 SELECT d."totalValueMinor" INTO expected_value FROM "InternalTransferRequest" t
 JOIN "InternalTransferDispatch" d ON d."transferId"=t.id
 JOIN "User" u ON u.id=NEW."closedBy" AND u.role='admin' AND u.active
 WHERE t.id=NEW."transferId" AND t.status='in_transit'
 AND t."requestedBy"<>NEW."closedBy" AND d."dispatchedBy"<>NEW."closedBy"
 AND NOT EXISTS(SELECT 1 FROM "InternalTransferReceipt" r WHERE r."transferId"=t.id AND r."receivedBy"=NEW."closedBy");
 IF NOT FOUND OR expected_value<>NEW."acceptedValueMinor" THEN
  RAISE EXCEPTION 'Transfer closure requires independent reconciled dispatch' USING ERRCODE='23514';
 END IF;
 SELECT count(*) INTO actual_receipts FROM "InternalTransferReceipt" WHERE "transferId"=NEW."transferId";
 IF actual_receipts<>NEW."receiptCount" OR actual_receipts=0 OR EXISTS(
  SELECT 1 FROM "InternalTransferDispatch" d
  JOIN "InternalTransferDispatchLot" l ON l."dispatchId"=d.id
  JOIN "StockDepletionLine" q ON q.id=l."depletionLineId"
  WHERE d."transferId"=NEW."transferId" AND (
   q.quantity<>(SELECT COALESCE(sum(r.quantity),0) FROM "InternalTransferReceiptLine" r WHERE r."dispatchLotId"=l.id)
   OR l."valueMinor"<>(SELECT COALESCE(sum(r."valueMinor"),0) FROM "InternalTransferReceiptLine" r WHERE r."dispatchLotId"=l.id)
  )
 ) THEN RAISE EXCEPTION 'Unreconciled transfer quantity or value' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END; $$ LANGUAGE plpgsql;
CREATE TRIGGER internal_transfer_closure_guard BEFORE INSERT ON "InternalTransferClosure"
 FOR EACH ROW EXECUTE FUNCTION verify_internal_transfer_closure();
CREATE TRIGGER internal_transfer_closure_append_only BEFORE UPDATE OR DELETE ON "InternalTransferClosure"
 FOR EACH ROW EXECUTE FUNCTION reject_transfer_dispatch_edit();
CREATE FUNCTION reject_receipt_after_transfer_closure() RETURNS trigger AS $$
BEGIN
 PERFORM id FROM "InternalTransferRequest" WHERE id=NEW."transferId" FOR UPDATE;
 IF EXISTS(SELECT 1 FROM "InternalTransferClosure" WHERE "transferId"=NEW."transferId")
 THEN RAISE EXCEPTION 'Transfer already closed' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END; $$ LANGUAGE plpgsql;
CREATE TRIGGER transfer_receipt_closed_guard BEFORE INSERT ON "InternalTransferReceipt"
 FOR EACH ROW EXECUTE FUNCTION reject_receipt_after_transfer_closure();
