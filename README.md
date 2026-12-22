# Duskgrid

[Play Duskgrid](https://chongqianli7.github.io/duskgrid-genlayer/) · [Studionet contract](https://explorer-studio.genlayer.com/address/0x9Dd211464086eD6a2a3829f7167755df314e2F8d) · [Recorded runs](evidence.json)

Run a fictional desert city for ten hours on an electricity budget set by the historical sun. Dispatch a garden, a tram or a forge each hour, bank surplus power and compete for a place on the daily board.

## Play a shift

1. Start with January 6, 2024. Select a time column and then a service. The cursor advances one hour. Use **Undo** to backtrack or select a leader to replay a plan.
2. Start with four charge. Before each action collect one charge per complete 100 Wh/m², capped at twelve stored charge. Unaffordable actions mark the first overdraft and prevent posting.
3. Store costs zero. Garden, Tram and Forge cost 3, 6 and 9 and earn 4, 9 and 15 respectively. Every complete set of three different services adds twelve, regardless of order. Each unit left at sunset adds one.
4. **Link pilot** connects an injected browser wallet. **Post score** signs the ten actions and a fresh ticket. The contract recomputes the battery trace and score. Only the best run per address can rank, with earlier runs winning ties. The board retains ten leaders.

On [January 6](https://chongqianli7.github.io/duskgrid-genlayer/?day=20240106), the first [recorded run](https://explorer-studio.genlayer.com/transactions/0x9410549b8f5c0c58d48b5f45d8758eb65d5897f9242d61a0b9c232152c489694) scored 75. The [three-set plan](https://explorer-studio.genlayer.com/transactions/0xcdc67d13a43f9a599003a89781ec5668530b97c98655e096716edf463642cdab) `1123231230` earns 84 service points, 36 set points and two charge. A [browser-signed replay](https://explorer-studio.genlayer.com/transactions/0x8cd15bd90e4634893467c1f97ec99ff78829b8b011d03a15dc8a01c742201c91) scored the same 122. The earlier entry keeps its rank.

## Who sets the energy budget?

Select days 1–28 of any month of 2024 and choose **Load**. For a new day, **Capture both feeds** asks GenLayer validators to fetch [NASA POWER](https://power.larc.nasa.gov/docs/faqs/other/) and [ECMWF ERA5 via Open-Meteo](https://open-meteo.com/en/docs/historical-weather-api). No client can provide samples or select a data host. Open **Solar sources** to inspect all twenty readings and both underlying URLs. All values are hourly estimates, not readings from a particular solar panel.

1. Align ten intervals beginning at 07:00–16:00 on a fixed UTC+09 game clock. POWER labels the beginning of each hour. Open-Meteo reports the preceding hour at its end, so 22:00 UTC on the first feed pairs with 23:00 on the second. A one-hour mean in W/m² has the same numerical value as that hour's Wh/m².
2. Verify the POWER coordinates, ERA5 grid cell, UTC timestamps and units. Truncate values to whole Wh/m². Validators independently reconstruct both ordered vectors. Missing samples, bad units, failed requests or disagreement prevent the write.
3. Compare the two accepted series. The lower reading sets the hour's budget. A peak absolute gap above 250 Wh/m² or a sum above 1,100 Wh/m² makes the entire edition practice-only. These are game limits. They do not establish which dataset is correct.

| Recorded edition | Peak | Sum | Contract decision |
| --- | ---: | ---: | --- |
| [January 6](https://explorer-studio.genlayer.com/transactions/0x5963709fa55246572d3a200c39f70e5af17683c3091e31becdaa9710906450d4) | 176 | 1,066 | OPEN |
| [February 18](https://explorer-studio.genlayer.com/transactions/0xd5e1a91ce3b675c63fdb8344bfb164cdb7db51809f82f62a115849e2d487cd45) | 308 | 1,185 | HELD |

[Inspect the held day](https://chongqianli7.github.io/duskgrid-genlayer/?day=20240218) to see the conflicting hour. **Recheck sources** is permissionless. A changed ranking decision or changed whole-charge vector creates a fresh edition with its own leaderboard. Submissions to an older edition fail. Insignificant changes leave the original evidence and scores intact, as in this [recheck](https://explorer-studio.genlayer.com/transactions/0x5c22b4d80b0049e863bf943e6ca2a7701eabbf7ad21083868b90262ad665f43d). Revisions depend on a caller requesting a recheck.

## Contract surface

| Method | Purpose |
| --- | --- |
| `capture(day)` | Create edition 1 for YYYYMMDD. |
| `refresh(day, epoch)` | Reconcile both feeds against the current integer edition. |
| `play(day, epoch, plan, ticket)` | Submit to an open edition. Digits 0–3 mean store, garden, tram and forge. Tickets are unique per sender across all days. |
| `board(day)` | Read the current edition, evidence and leaderboard. |
| `edition(day, epoch)` | Read the current or an archived edition. |
| `run(player, ticket)` | Read immutable scores and battery traces. |

These are open-book challenges. Copying a plan or using multiple wallets is possible. There are no prizes or identity guarantees.

## Browser and verification

Use Node.js 24 and Python 3.12. Install with `npm ci`, start with `npm run dev` and create a relative-path static build with `npm run build`. The browser uses genlayer-js 2.2.1 on Stable Studionet (61999). The initial snapshot comes from the checked-in evidence. A successful refresh replaces it with finalized state. Reads require no wallet.

Writes require a browser wallet with test GEN. Review the estimated consensus deposit before signing. The app checks deployed source bytes, remembers a pending intent and hash locally, then verifies the exact call, sender, destination, majority agreement, successful execution and matching state. **Resume** checks an interrupted transaction without resending it. If no hash was saved, check wallet history before clearing an unsent request. Clearing browser storage loses local recovery data.

`npm test` exercises contract logic with a simulated host and runs JavaScript tests. `npm run verify` independently checks the deployed source, recorded transactions and stable readbacks against the live RPC without a signing key. A network outage or a reset of the hosted development chain can prevent verification.
