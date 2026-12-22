import { createClient } from "genlayer-js";
import { studionet } from "genlayer-js/chains";
import { formatEther } from "viem";
import source from "./contract.py?raw";
import { address } from "./evidence.json";
import { verifyReceipt } from "./guard.mjs";
const reader = createClient({
  chain: studionet,
  provider: {
    request: ({ method, params }) =>
      fetch(studionet.rpcUrls.default.http[0], {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: 1, jsonrpc: "2.0", method, params }),
      })
        .then((r) => r.json())
        .then((r) => {
          if (r.error) throw Error(r.error.message);
          return r.result;
        }),
  },
});
const by = (id) => document.getElementById(id);
export const short = (s) => s.slice(0, 6) + "…" + s.slice(-4);
export const link = "https://explorer-studio.genlayer.com/";
export const say = (s) => (by("notice").textContent = s);
export const fail = (e) =>
  say((e?.shortMessage || e?.message || String(e)).slice(0, 200));
const key = "pending-" + address;
const pending = () => JSON.parse(localStorage.getItem(key) || "null");
let provider,
  account,
  busy = false;
const choices = new Map();
window.addEventListener("eip6963:announceProvider", (e) =>
  choices.set(e.detail.provider, String(e.detail.info.name).slice(0, 45)),
);
window.dispatchEvent(new Event("eip6963:requestProvider"));
function forget() {
  account = null;
  by("wallet").textContent = by("wallet").dataset.label;
}
async function use(p) {
  provider?.removeListener?.("accountsChanged", forget);
  provider?.removeListener?.("chainChanged", forget);
  forget();
  provider = p;
  const [a] = await p.request({ method: "eth_requestAccounts" });
  const chainId = "0xf22f";
  if (Number(await p.request({ method: "eth_chainId" })) !== 61999) {
    try {
      await p.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId }],
      });
    } catch (e) {
      if (e.code !== 4902) throw e;
      await p.request({
        method: "wallet_addEthereumChain",
        params: [
          {
            chainId,
            chainName: "GenLayer Studionet",
            rpcUrls: studionet.rpcUrls.default.http,
            nativeCurrency: studionet.nativeCurrency,
            blockExplorerUrls: [link],
          },
        ],
      });
    }
  }
  if (Number(await p.request({ method: "eth_chainId" })) !== 61999 || !a)
    throw Error("Select Studionet 61999 in your wallet.");
  account = a.toLowerCase();
  p.on?.("accountsChanged", forget);
  p.on?.("chainChanged", forget);
  by("wallet").textContent = short(account);
  say("Connected to Studionet · " + short(account));
}
export function walletMenu() {
  const box = by("choices");
  box.replaceChildren();
  if (!choices.size && window.ethereum)
    choices.set(window.ethereum, "Browser wallet");
  for (const [p, name] of choices) {
    const b = document.createElement("button");
    b.textContent = name;
    b.onclick = () => {
      by("connect").close();
      use(p).catch(fail);
    };
    box.append(b);
  }
  if (!choices.size)
    box.textContent =
      "No injected wallet found. Open this page with a browser wallet to sign.";
  if (account) {
    const b = document.createElement("button");
    b.textContent = "Disconnect locally";
    b.onclick = () => {
      forget();
      by("connect").close();
      say("Disconnected");
    };
    box.append(b);
  }
  by("connect").showModal();
}
export async function read(functionName, ...args) {
  const v = await reader.readContract({
    address,
    functionName,
    args,
    transactionHashVariant: "latest-final",
  });
  return v ? JSON.parse(v) : null;
}
function stamp(p) {
  by("retry").hidden = !p;
  if (p?.hash) {
    by("tx").href = link + "transactions/" + p.hash;
    by("tx").hidden = false;
  }
}
function save(p) {
  localStorage.setItem(key, JSON.stringify(p));
  stamp(p);
}
function clear() {
  localStorage.removeItem(key);
  stamp(null);
}
let readback;
async function finish(p) {
  if (!p.hash) {
    const hash = prompt(
      "Check wallet activity first. Paste the transaction hash, or enter UNSENT only if no transaction was sent.",
    );
    if (hash === "UNSENT") {
      clear();
      say("Unsent request cleared.");
      return;
    }
    if (!/^0x[a-f0-9]{64}$/i.test(hash))
      throw Error("Request still held. Check wallet activity.");
    p.hash = hash;
    save(p);
  }
  say("Submitted · Waiting for validator finality…");
  const tx = await reader.waitForTransactionReceipt({
    hash: p.hash,
    waitUntil: "finalized",
    fullTransaction: true,
    retries: 45,
    interval: 3000,
  });
  try {
    verifyReceipt(tx, p, address);
  } catch (e) {
    if (e.terminal) clear();
    else if (/identity mismatch|Unexpected contract call/.test(e.message)) {
      save({ ...p, hash: null });
      by("tx").hidden = true;
    }
    throw e;
  }
  say("Finalized · Checking saved state…");
  await readback(p);
  clear();
  say("Finalized · Contract state verified");
}
async function exclusive(fn) {
  if (busy) return;
  busy = true;
  try {
    await fn();
  } catch (e) {
    fail(e);
  } finally {
    busy = false;
  }
}
export function write(method, args) {
  return exclusive(async () => {
    if (pending()) throw Error("Resolve the pending transaction first.");
    if (!account) {
      walletMenu();
      say("Connect first, then submit again.");
      return;
    }
    const signer = account,
      selected = provider;
    say("Checking contract and estimating the deposit…");
    if ((await reader.getContractCode(address)) !== source)
      throw Error("Contract source mismatch.");
    const proxy = {
      request: async (req) => {
        if (req.method !== "eth_sendTransaction") return selected.request(req);
        if (account !== signer || provider !== selected || pending())
          throw Error("Wallet changed or request pending.");
        const p = { method, args, signer };
        save(p);
        try {
          const hash = await selected.request(req);
          save({ ...p, hash });
          return hash;
        } catch (e) {
          if (e.code === 4001) clear();
          throw e;
        }
      },
    };
    const client = createClient({
      chain: studionet,
      account: signer,
      provider: proxy,
    });
    const fees = await client.estimateTransactionFees();
    if (
      !confirm(
        method +
          " on Studionet\n" +
          args.join("\n") +
          "\nConsensus deposit " +
          formatEther(fees.feeValue) +
          " test GEN. All input is public.",
      )
    ) {
      say("Cancelled before signing.");
      return;
    }
    by("tx").hidden = true;
    say("Confirm in your wallet…");
    const hash = await client.writeContract({
      address,
      functionName: method,
      args,
      fees,
      value: 0n,
      leaderOnly: false,
    });
    const p = pending();
    if (!p || p.hash !== hash) throw Error("Check your wallet activity.");
    await finish(p);
  });
}
export function setup(fn) {
  readback = fn;
  by("wallet").onclick = walletMenu;
  by("retry").onclick = () => exclusive(() => finish(pending()));
  by("contract").href = link + "address/" + address;
  stamp(pending());
  if (pending()) say("Pending transaction saved · Resume to check its status.");
}
