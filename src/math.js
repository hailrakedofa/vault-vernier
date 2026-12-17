/* A model of fee-free ratios, not a source of live vault quotes. */
const Vernier = (() => {
  'use strict';
  const MAX = (1n << 256n) - 1n;
  const MAX_DECIMALS = 36;
  const OPS = {
    deposit:  { name: 'Deposit',  method: 'previewDeposit',  in: 'asset', out: 'share', up: false, intent: 'Shares received',      direction: 'assets → shares' },
    mint:     { name: 'Mint',     method: 'previewMint',     in: 'share', out: 'asset', up: true,  intent: 'Assets required',      direction: 'shares → assets' },
    withdraw: { name: 'Withdraw', method: 'previewWithdraw', in: 'asset', out: 'share', up: true,  intent: 'Shares required',      direction: 'assets → shares' },
    redeem:   { name: 'Redeem',   method: 'previewRedeem',   in: 'share', out: 'asset', up: false, intent: 'Assets received',      direction: 'shares → assets' }
  };
  const PRESETS = {
    steps: { model: 'ratio', asset: 0, share: 0, offset: 0, mode: 'tokens', assets: '160', shares: '100', inputs: { asset: '7', share: '7' }, operation: 'deposit' },
    decimals: { model: 'ratio', asset: 6, share: 18, offset: 0, mode: 'tokens', assets: '17700000000', shares: '10000000000000000000000', inputs: { asset: '742310001', share: '419384181355932203389' }, operation: 'deposit' },
    empty: { model: 'oz', asset: 6, share: 9, offset: 3, mode: 'tokens', assets: '0', shares: '0', inputs: { asset: '1750000', share: '1750000000' }, operation: 'deposit' }
  };
  const pow10 = d => 10n ** BigInt(d);
  const uint = x => typeof x === 'bigint' && x >= 0n && x <= MAX;
  function parse(raw, decimals = 0) {
    if (!Number.isInteger(decimals) || decimals < 0 || decimals > MAX_DECIMALS) throw new Error('Decimals must be 0–36.');
    if (typeof raw !== 'string' || raw.length > 120) throw new Error('Enter a shorter number.');
    const value = raw.trim();
    if (!/^\d+(?:\.\d+)?$/.test(value) || (!decimals && value.includes('.'))) throw new Error(decimals ? 'Use a plain non-negative decimal, such as 0.5.' : 'Use a non-negative whole number.');
    const [whole, fraction = ''] = value.split('.');
    if (fraction.length > decimals) throw new Error('Too many decimal places for this token.');
    const n = BigInt(whole) * pow10(decimals) + BigInt(fraction.padEnd(decimals, '0') || '0');
    if (!uint(n)) throw new Error('Value exceeds the uint256 maximum.');
    return n;
  }
  function format(raw, decimals = 0) {
    if (decimals === 0) return String(raw);
    const n = String(raw).padStart(decimals + 1, '0');
    const fractional = n.slice(-decimals).replace(/0+$/, '');
    return n.slice(0, -decimals) + (fractional ? '.' + fractional : '');
  }
  function reserve(model, assets, shares, offset) {
    if (!uint(assets) || !uint(shares)) throw new Error('Reserves must be uint256.');
    if (model === 'ratio') {
      if (!assets || !shares) throw new Error('Reserve ratio needs nonzero assets and shares. For a virtual starting ratio, select the OpenZeppelin model.');
      return { assets, shares };
    }
    if (model !== 'oz' || !Number.isInteger(offset) || offset < 0 || offset > 18) throw new Error('Enter an OpenZeppelin decimal offset from 0 to 18.');
    const A = assets + 1n, S = shares + pow10(offset);
    if (!uint(A) || !uint(S)) throw new Error('Adding virtual reserves exceeds uint256.');
    return { assets: A, shares: S };
  }
  function quote(operation, amount, r) {
    if (!Object.hasOwn(OPS, operation) || !uint(amount) || !r?.assets || !r?.shares) throw new Error('Invalid ratio or quantity.');
    const op = OPS[operation];
    const multiplier = op.in === 'asset' ? r.shares : r.assets;
    const denominator = op.in === 'asset' ? r.assets : r.shares;
    const numerator = amount * multiplier;
    const floor = numerator / denominator;
    const remainder = numerator % denominator;
    const ceil = floor + (remainder ? 1n : 0n);
    const result = op.up ? ceil : floor;
    return { result, floor, ceil, remainder, denominator, numerator, multiplier, fits: uint(result) };
  }
  function scale(value, span, resolution = 10000n) {
    if (!span) return 0;
    return Number((value * resolution) / span) / Number(resolution);
  }
  function sampleAmounts(center) {
    const left = center > 4n ? center - 4n : 0n;
    const start = left > MAX - 8n ? MAX - 8n : left;
    return Array.from({ length: 9 }, (_, i) => start + BigInt(i));
  }
  function serialQuote(q) {
    const { result, remainder, denominator, numerator, fits } = q;
    return { result: String(result), remainder: String(remainder), denominator: String(denominator), numerator: String(numerator), fits };
  }
  function fixture(s, expected) {
    return { schema: 'vault-vernier/1', assumptions: 'fee-free constant snapshot; no vault call or execution checks', snapshot: {
      model: s.model, assetDecimals: s.asset, shareDecimals: s.share, offset: s.model === 'oz' ? s.offset : 0, totalAssetsRaw: String(s.assets), totalSupplyRaw: String(s.shares)
    }, operation: s.operation, amountRaw: String(s.amount), expected: serialQuote(expected) };
  }
  function readFixture(f) {
    if (f?.schema !== 'vault-vernier/1' || typeof f.snapshot !== 'object' || f.snapshot === null || !Object.hasOwn(OPS, f.operation)) throw new Error('This is not a Vault Vernier v1 fixture.');
    const s = f.snapshot;
    if (s.model !== 'ratio' && s.model !== 'oz') throw new Error('Unsupported fixture model.');
    const digits = d => Number.isInteger(d) && d >= 0 && d <= MAX_DECIMALS;
    if (!digits(s.assetDecimals) || !digits(s.shareDecimals)) throw new Error('Fixture decimal counts must be integers from 0 to 36.');
    if (s.model === 'oz' && s.shareDecimals !== s.assetDecimals + s.offset) throw new Error('Fixture share decimals must equal asset decimals plus the offset.');
    const A = parse(s.totalAssetsRaw), S = parse(s.totalSupplyRaw), amount = parse(f.amountRaw);
    const expected = serialQuote(quote(f.operation, amount, reserve(s.model, A, S, s.offset)));
    if (Object.keys(expected).some(k => f.expected?.[k] !== expected[k])) throw new Error('Fixture expected result disagrees with the exact calculation. Nothing was imported.');
    const op = OPS[f.operation];
    return { model: s.model, asset: s.assetDecimals, share: s.shareDecimals, offset: s.model === 'oz' ? s.offset : 0, mode: 'raw', assets: String(A), shares: String(S), inputs: { asset: '0', share: '0', [op.in]: String(amount) }, operation: f.operation };
  }
  return { MAX, MAX_DECIMALS, OPS, PRESETS, parse, format, reserve, quote, scale, sampleAmounts, fixture, readFixture };
})();
if (typeof module !== 'undefined') module.exports = Vernier;
