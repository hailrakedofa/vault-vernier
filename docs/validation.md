# Validation

## Commands

- `npm test`: 23 tests; also fails if the checked-in portable HTML differs from a fresh build.
- `python test/browser.py`: 116 browser assertions, or 121 with an `AXE_JS` path (five axe scans).
- `python test/browser.py --file /path/to/downloaded/Vault-Vernier.html`: run the same browser checks on the actual portable copy.

The browser runner opens the HTML through a file URL, sets its browser context offline, and rejects unexpected HTTP(S) requests. It tests returning from a failed edit, lossless mode switches, all four operation directions, two precision models, fixture download and import with rejection of modified expectations, touches, keyboard focus after chart selection, and layouts from 320 to 1600 px. No browser network calls or page errors were observed.

Sample: the plain 160/100 reserve model at input 7 calculates 700/160 shares. Floor = 4, ceil = 5, fractional part = 60/160 of a raw share. The 6/18-decimal preset checks values too large for IEEE-754 exact integers. The empty OpenZeppelin v5 baseline with base decimals 6 and offset 3 calculates 1,750,000 raw assets → 1,750,000,000 raw shares.

These results do not validate other contracts, fees, chain pricing, a physical phone, Safari, or Firefox. No wallets or mainnet transactions are part of this tool.
