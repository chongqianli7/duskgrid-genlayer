# Duskgrid

[Play Duskgrid](https://chongqianli7.github.io/duskgrid-genlayer/) · [Studionet contract](https://explorer-studio.genlayer.com/address/0xDB9e3F803C1C45aA4697D2977bc9f7D5B9ac6be6) · [Recorded runs](evidence.json)

Run a fictional desert city for ten hours on an electricity budget set by the historical sun. Dispatch a garden, a tram or a forge each hour, bank surplus power and compete for a place on the daily board.

## Play a shift

1. Start with January 6, 2024. Select a time column and then a service. The cursor advances one hour. Use **Undo** to backtrack or select a leader to replay a plan.
2. Start with four charge. Before each action collect one charge per complete 100 Wh/m², capped at twelve stored charge. Unaffordable actions mark the first overdraft and prevent posting.
3. Store costs zero. Garden, Tram and Forge cost 3, 6 and 9 and earn 4, 9 and 15 respectively. Every complete set of three different services adds twelve, regardless of order. Each unit left at sunset adds one.
4. **Link pilot** connects an injected browser wallet. **Post score** signs the ten actions and a fresh ticket. The contract recomputes the battery trace and score. Only the best run per address can rank, with earlier runs winning ties. The board retains ten leaders.

The two recorded plans for January 6 score [77](https://explorer-studio.genlayer.com/transactions/0x02f7e14297ebfc75dce2dd225df3c37fb9409fb3ed720da70a11c1a33c229b8e) and [125](https://explorer-studio.genlayer.com/transactions/0x5bfb35e07f78946f6be55ad148b811c063893eac4f1c1aecdaa8f31b8710585b). The second plan, `1123231231`, earns 88 service points, 36 set points and one remaining charge.

## Who sets the energy budget?

Select a day from the first 28 days of any month of 2024, then **Load**. If the day is missing, **Capture from NASA** asks GenLayer validators to fetch the [NASA POWER hourly series](https://power.larc.nasa.gov/api/temporal/hourly/point?parameters=ALLSKY_SFC_SW_DWN&community=RE&longitude=133.88&latitude=-23.70&start=20240106&end=20240106&format=JSON&time-standard=LST). The client supplies only the date. No game operator can choose or edit the sunlight vector.

Each node checks the point at 23.70° S, 133.88° E, units, date and local solar time. It extracts 07:00 through 16:00, rejects missing, negative or out-of-range samples and truncates each to whole Wh/m². Exact agreement on the ten integers ignores API metadata and timing noise. A failed read or disagreement cannot create a playable day. A successful capture is permanent even if NASA revises the archive. The record represents a NASA POWER grid point. Charge conversion and city consumption are game rules.

## Contract surface

| Method | Purpose |
| --- | --- |
| `capture(day)` | Freeze one YYYYMMDD board and its source URL. |
| `play(day, plan, ticket)` | Append a scored run. Digits 0–3 mean store, garden, tram and forge. A sender can use each alphanumeric ticket once across days. |
| `board(day)` | Return the current board, including the ten readings, run count and ranked plans. |
| `run(player, ticket)` | Read an immutable run, even after it drops out of the ranking. |

These are open-book challenges. Copying a plan or using multiple wallets is possible. There are no prizes or identity guarantees.

## Browser and verification

Use Node.js 24 and Python 3.12. Install with `npm ci`, start with `npm run dev` and create a relative-path static build with `npm run build`. The browser uses genlayer-js 2.2.1 on Stable Studionet (61999). The initial snapshot comes from the checked-in evidence. A successful refresh replaces it with finalized state. Reads require no wallet.

Writes require a browser wallet with test GEN. Review the estimated consensus deposit before signing. The app checks deployed source bytes, remembers a pending intent and hash locally, then verifies the exact call, sender, destination, majority agreement, successful execution and matching state. **Resume** checks an interrupted transaction without resending it. If no hash was saved, check wallet history before clearing an unsent request. Clearing browser storage loses local recovery data.

`npm test` exercises contract logic with a simulated host and runs JavaScript tests. `npm run verify` independently checks the deployed source, recorded transactions and stable readbacks against the live RPC without a signing key. A network outage or a reset of the hosted development chain can prevent verification.
