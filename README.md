# Vault Vernier

Vault Vernier is an **offline ERC-4626 rounding calculator** for anyone writing or reviewing vault integrations. The live staircase shows where whole raw units change, compares each result to the exact ratio, and saves a repeatable JSON test fixture. No wallet, RPC, account, or setup.

![Vault Vernier in Chromium: a deposit of 7 asset units produces 4 share units, with the exact fraction marked above the result.](docs/vault-vernier.webp)

## Try it in 30 seconds

1. Open [Vault-Vernier.html](Vault-Vernier.html), choose **Download raw file**, and open the saved HTML in a modern browser.
2. The built-in **Rounding steps** example starts with 160 total asset units and 100 total share units. **Deposit** for 7 assets yields **4 shares**, rounding 4.375 down. Switch to **Withdraw**: receiving those same 7 assets requires **5 shares** in this model.
3. Click a number under the curve or use **− / +** to move by one raw unit. **Save fixture** exports the snapshot, operation, exact numerator, denominator, remainder, and expected result. Load it back to confirm the same result; a modified fixture whose expected result is wrong is rejected.

## Choose a snapshot

| Model | What the computation uses |
| --- | --- |
| Plain reserve ratio | Positive raw `totalAssets` and `totalSupply`; the effective shares/asset rate is `S / A`. |
| OpenZeppelin v5 baseline | Effective reserves `A + 1` and `S + 10^offset`; share decimals are asset decimals plus offset. This also supplies a modeled rate for an empty vault. |

**Tokens** takes a decimal display amount; **Raw units** takes the integer passed to a contract method. Switching does not change the underlying integer. For a precision check, the **6 ↔ 18 decimals** preset converts 742.310001 asset tokens to 419.384181355932203389 share tokens. All arithmetic uses JavaScript BigInt; only plot geometry is approximate. The plot shows nine nearby valid integer inputs and marks the exact fraction between two raw output units.

| Modeled operation | Known input | Modeled output | Rounding |
| --- | --- | --- | --- |
| Deposit | Assets in | Shares received | Down |
| Mint | Shares wanted | Assets required | Up |
| Withdraw | Assets wanted | Shares required | Up |
| Redeem | Shares in | Assets received | Down |

This is **not a quote from a deployed vault**. It computes fee-free ratios for a fixed snapshot and does not model implementation overrides, fees, liquidity, user limits, balances, approval, or future state changes. ERC-4626 `convertTo*` methods round down and exclude fees. Actual `preview*` methods account for applicable fees but not the user or vault limits that `max*` handles. An out-of-range math result is labeled rather than clamped. This tool does not construct transactions or determine whether an operation would succeed.

The controls support decimal precisions 0–36 and OpenZeppelin offsets 0–18. See the [ERC-4626 standard](https://eips.ethereum.org/EIPS/eip-4626) and the [OpenZeppelin Contracts v5.4.0 baseline implementation](https://github.com/OpenZeppelin/openzeppelin-contracts/blob/v5.4.0/contracts/token/ERC20/extensions/ERC4626.sol).

## Build and test

No Node dependencies are required. Use Node 20+:

```sh
npm test
npm run build
```

The unit suite exercises exact parsing, both rounding directions, all four operations, overflow boundaries, empty virtual reserves, fixture validation, and 5,000 deterministic rounding vectors. To reproduce the separate UI tests, install Python Playwright and its Chromium browser, then run `python test/browser.py`. Set `CHROMIUM` to an existing browser executable if needed; give `AXE_JS` the path to an axe-core browser distribution for the optional accessibility checks.

[Validation notes](docs/validation.md) · [MIT license](LICENSE)

> Share: Vault Vernier puts a ruler on ERC-4626 rounding. Step through raw units, see the exact fraction, and save your vault case as a test fixture. Runs entirely offline.
