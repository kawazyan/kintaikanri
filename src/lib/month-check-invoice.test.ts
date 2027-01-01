import { test } from "node:test";
import assert from "node:assert/strict";
import { decideInvoiceAction, lostInRebuild } from "./month-check-invoice";
import type { StatementSnapshot } from "./invoice-draft";

const staff = (name: string) => ({ name, extras: [] });
const snap = (o: object = {}) => ({ staff: [staff("A")], baseline: { staff: [], clientExtras: [] }, ...o }) as unknown as StatementSnapshot;

test("下書きがなければ、回答がそろったら作る", () => {
  assert.equal(decideInvoiceAction(null, []).kind, "CREATE");
  assert.equal(decideInvoiceAction(null, ["A"]).kind, "WAIT");
});

test("下書きは作り直し、承認済み・送付済み・手で作ったものは残す", () => {
  assert.equal(decideInvoiceAction({ status: "DRAFT", statement: snap() }, ["A"]).kind, "REBUILD");
  for (const status of ["APPROVED", "FINALIZED", "REISSUED"]) assert.equal(decideInvoiceAction({ status, statement: snap() }, []).kind, "MANUAL");
  assert.equal(decideInvoiceAction({ status: "DRAFT", statement: snap({ manualLines: [{}] }) }, []).kind, "MANUAL");
  assert.equal(decideInvoiceAction({ status: "DRAFT", statement: snap({ baseline: undefined }) }, []).kind, "MANUAL");
});

test("作り直しで消える人を見つける", () => {
  assert.deepEqual(lostInRebuild(snap({ staff: [staff("A"), staff("篠山")] }), snap()), ["篠山"]);
  assert.deepEqual(lostInRebuild(snap(), snap()), []);
});

test("同じ人の2行目(前の月の分)や共通の項目が消える作り直しも見つける", () => {
  assert.deepEqual(lostInRebuild(snap({ staff: [staff("A"), staff("A")] }), snap()), ["A"]);
  assert.deepEqual(lostInRebuild(snap({ clientExtras: [{ label: "販促費" }] }), snap()), ["販促費"]);
});
