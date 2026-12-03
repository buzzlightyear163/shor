# SHOR ($SHOR)

> Your wallet vs. a quantum computer.

Paste a SOL, BTC or ETH address. The site checks whether the wallet's public key is already visible on-chain, then runs a scaled-down Shor attack on a real state-vector simulator in the browser. Everything runs client-side; no API keys.

## Fill in before launch (CONFIG at the top of the script in `index.html`)

```js
const CONFIG = { ca: "", x: "https://x.com/", site: "", ticker: "$SHOR", object: "keylock", theme: "phosphor", qday: 2032 };
```

- `ca`: the coin's CA. Empty shows "posted here and on X at launch". Filled in, the buy buttons point to `https://pump.fun/coin/<ca>`.
- `x`: the project's X link.
- `site`: the domain (used in the "post on X" text from the result card).
- `qday`: the year shown as "survives until" for exposed keys (an estimate, labelled as one).

Edit in `src/index.src.html`, then run `python3 build.py src` and copy `src/index.html` to the root. Or edit `index.html` directly.

## Deploy

GitHub → Vercel. Framework: **Other**, no build command, output = root. Every push to `main` deploys.

## What's live and what's curated

| Part | Status |
|---|---|
| BTC exposure (address type + spends) | live, mempool.space (fallback blockstream.info) |
| ETH exposure (nonce, contract or not, balance) | live, public RPC (publicnode, llamarpc, 1rpc) |
| SOL exposure (ed25519 on-curve check, balance) | check runs in the browser; balance via public RPC (publicnode, fallback mainnet-beta) |
| Shor simulator (factor 15/21, 5-bit toy key on y² = x³ + 6x + 7 mod 23) | real state-vector simulation, up to 15 qubits |
| Result card (PNG) + post on X | live |
| Qubit estimates and timeline | curated, with a source on every row |
| The agent log's narration | preview (scripted wording, the numbers are real) |
| "Survives until" | estimate, not a forecast |

## Check after deploy

1. Fonts: JetBrains Mono loads (from Google Fonts).
2. X preview: paste the URL in the X composer, `og.png` should show.
3. Live data: try the three example chips (genesis, binance wallet, weth contract) plus your own SOL address. If an RPC is down, the next one in the list takes over.

## Files

- `index.html`: the site (CSS, termkit.js and sim.js inlined)
- `og.png`, `fav.png`: X preview and favicon
- `src/`: sources (`index.src.html`, `site.css`, `termkit.js`, `sim.js`, `build.py`)
