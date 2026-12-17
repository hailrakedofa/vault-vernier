const {test}=require('node:test');
const assert=require('node:assert/strict');
const v=require('../src/math');
const r=v.reserve('ratio',160n,100n,0);
test('parses six decimals exactly',()=>assert.equal(v.parse(' 0.000001 ',6),1n));
test('parses large exact amounts without floating point',()=>assert.equal(v.parse('9007199254740993.000000000000000001',18),9007199254740993000000000000000001n));
test('rejects ambiguous or non-plain quantities',()=>['-1','+1','1e9','1,000','1_0','5.','NaN','0xA',''].forEach(x=>assert.throws(()=>v.parse(x,6))));
test('rejects fractional raw units and excess precision',()=>{assert.throws(()=>v.parse('4.0',0));assert.throws(()=>v.parse('1.0000001',6));});
test('round-trips initialized base units for 0–36 decimals',()=>{for(let d=0;d<=36;d++)for(const x of [0n,1n,991999000n,v.MAX])assert.equal(v.parse(v.format(x,d),d),x);});
test('rejects values above uint256',()=>assert.throws(()=>v.parse(String(v.MAX+1n)),/uint256/));
test('plain ratio refuses undefined zero reserve',()=>{assert.throws(()=>v.reserve('ratio',0n,1n,0));assert.throws(()=>v.reserve('ratio',1n,0n,0));});
test('OpenZeppelin baseline adds exactly one virtual asset and 10**offset shares',()=>assert.deepEqual(v.reserve('oz',97n,12n,3),{assets:98n,shares:1012n}));
test('OpenZeppelin empty vault with 6 asset decimals, offset 3, share decimals 9',()=>assert.equal(v.quote('deposit',1750000n,v.reserve('oz',0n,0n,3)).result,1750000000n));
test('OpenZeppelin virtual addition flags checked arithmetic at uint256 boundary',()=>{assert.throws(()=>v.reserve('oz',v.MAX,1n,0),/uint256/);assert.throws(()=>v.reserve('oz',1n,v.MAX-999n,3),/uint256/);});
test('bounds virtual offset',()=>[-1,19,1.5].forEach(o=>assert.throws(()=>v.reserve('oz',2n,1n,o))));
test('deposit floors and discloses exact remainder',()=>{const q=v.quote('deposit',7n,r);assert.equal(q.result,4n);assert.equal(q.remainder,60n);assert.equal(q.denominator,160n);});
test('withdraw ceils the same gross input and ratio',()=>assert.equal(v.quote('withdraw',7n,r).result,5n));
test('mint ceils asset cost; redeem floors asset receipt',()=>{assert.equal(v.quote('mint',7n,r).result,12n);assert.equal(v.quote('redeem',7n,r).result,11n);});
test('ceil does not add a unit to an exact integer',()=>assert.equal(v.quote('withdraw',8n,r).result,5n));
test('positive input can round to zero',()=>{assert.equal(v.quote('deposit',1n,r).result,0n);assert.equal(v.quote('withdraw',1n,r).result,1n);});
test('returns exact overflow indicator without truncation',()=>{const q=v.quote('deposit',2n,v.reserve('ratio',1n,v.MAX,0));assert.equal(q.result,2n*v.MAX);assert.equal(q.fits,false);});
test('wide intermediate product with representable result',()=>{const q=v.quote('mint',v.MAX,v.reserve('ratio',v.MAX,v.MAX,0));assert.equal(q.result,v.MAX);assert.equal(q.fits,true);});
test('nearby 9 samples include 0, selected amount, and uint256 maximum without wrapping',()=>{for(const x of [0n,1n,4n,25n,v.MAX-1n,v.MAX]){const s=v.sampleAmounts(x);assert.equal(s.length,9);assert.equal(new Set(s).size,9);assert.ok(s.includes(x)&&s.every(a=>a>=0n&&a<=v.MAX));}});
test('fraction scaling handles numbers beyond Number range without overflow',()=>assert.equal(v.scale(375n*10n**380n,1000n*10n**380n),.375));
test('exported fixture round-trips each operation and presentation units',()=>{
  for(const op of Object.keys(v.OPS)){
    const f=v.fixture({model:'ratio',asset:6,share:18,offset:0,assets:160n,shares:100n,amount:7n,operation:op},v.quote(op,7n,r));
    const s=v.readFixture(JSON.parse(JSON.stringify(f)));
    assert.equal(s.operation,op);assert.equal(s.inputs[v.OPS[op].in],'7');
  }
});
test('import rejects spoofed expectations, incorrect versions and inconsistent OZ decimals',()=>{
  const f=v.fixture({model:'oz',asset:6,share:9,offset:3,assets:0n,shares:0n,amount:5n,operation:'deposit'},v.quote('deposit',5n,v.reserve('oz',0n,0n,3)));
  assert.throws(()=>v.readFixture({...f,expected:{...f.expected,result:'5001'}}),/disagrees/);
  assert.throws(()=>v.readFixture({...f,snapshot:{...f.snapshot,shareDecimals:8}}),/share decimals/);
  assert.throws(()=>v.readFixture({...f,schema:'vault-vernier/2'}),/not a Vault Vernier/);
});
test('5,000 deterministic vectors satisfy independent rounding inequalities',()=>{
  let seed=103n;
  const next=()=>{seed=(1103515245n*seed+12345n)%(2n**31n);return seed;};
  for(let i=0;i<1250;i++){
    const a=next()+1n,s=next()+1n,x=next()*next()*next();
    for(const [op,aToS,up] of [['deposit',true,false],['mint',false,true],['withdraw',true,true],['redeem',false,false]]){
      const got=v.quote(op,x,{assets:a,shares:s}).result;
      const d=aToS?a:s,m=aToS?s:a;
      if(up) {assert.ok(got*d>=x*m);assert.ok((got-1n)*d<x*m);}
      else {assert.ok(got*d<=x*m);assert.ok((got+1n)*d>x*m);}
    }
  }
});
