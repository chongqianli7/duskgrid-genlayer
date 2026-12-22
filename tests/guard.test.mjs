import test from "node:test";
import assert from "node:assert/strict";
import { abi } from "genlayer-js";
import { verifyReceipt } from "../guard.mjs";
const intent = {
  hash: "0x01",
  method: "sample",
  signer: "0x02",
  args: ["x", "02"],
};
const tx = {
  hash: intent.hash,
  sender: intent.signer,
  recipient: "0x03",
  num_of_initial_validators: 5,
  leader_only: false,
  statusName: "FINALIZED",
  result_name: "MAJORITY_AGREE",
  txExecutionResultName: "FINISHED_WITH_RETURN",
  data: {
    calldata: {
      raw: abi.calldata.encode(
        abi.calldata.makeCalldataObject(intent.method, intent.args),
      ),
    },
  },
};
test("final receipt binds execution, sender, contract and raw call", () => {
  verifyReceipt(tx, intent, "0x03");
  for (const patch of [
    { hash: "0x04" },
    { sender: "0x05" },
    { recipient: "0x06" },
    { num_of_initial_validators: 1 },
    { leader_only: true },
    { statusName: "ACCEPTED" },
    { result_name: "MAJORITY_DISAGREE" },
    { txExecutionResultName: "FINISHED_WITH_ERROR" },
  ]) {
    assert.throws(() => verifyReceipt({ ...tx, ...patch }, intent, "0x03"));
  }
  assert.throws(() =>
    verifyReceipt(tx, { ...intent, args: ["x", "2"] }, "0x03"),
  );
});
