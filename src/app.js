(() => {
  'use strict';
  const V = Vernier, O = V.OPS;
  const $ = id => document.getElementById(id);
  const keys = ['assets', 'shares', 'amount', 'asset-digits', 'share-digits', 'offset', 'model'];
  let state, result, requestID = 0, currentPreset;
  const fieldTypes = { assets: 'asset', shares: 'share' };
  const abbrev = n => String(n).length <= 7 ? String(n) : String(n).slice(0,3)+'…'+String(n).slice(-2);
  const isLive = n => typeof n === 'bigint';
  const showField = (n, unit) => V.format(n, state.mode === 'raw' ? 0 : state[unit]);
  const announce = (id, value) => { if ($(id).textContent !== value) $(id).textContent = value; };

  function decimal(id, limit) {
    const t = $(id).value.trim();
    if (!/^\d{1,2}$/.test(t) || Number(t) > limit) throw new Error('Enter a whole number from 0 to '+limit+'.');
    return Number(t);
  }
  function label(operation) {
    return ({ deposit: 'Assets to deposit', mint: 'Shares to mint', withdraw: 'Assets to withdraw', redeem: 'Shares to redeem' })[operation];
  }
  function markPreset(preset) {
    currentPreset = preset;
    $('presets').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed',String(b.dataset.preset===preset)));
  }
  function setup(s, preset) {
    state = { ...s, inputs:{ ...s.inputs } };
    $('model').value = state.model;
    $('asset-digits').value = state.asset;
    $('share-digits').value = state.share;
    $('offset').value = state.offset;
    $(state.mode).checked = true;
    document.querySelector('input[name=operation][value="'+state.operation+'"]').checked = true;
    $('assets').value = showField(BigInt(state.assets), 'asset');
    $('shares').value = showField(BigInt(state.shares), 'share');
    const op = O[state.operation];
    $('amount').value = showField(BigInt(state.inputs[op.in]),op.in);
    $('file-status').textContent = '';
    markPreset(preset);
    calculate();
  }
  function renderMethods() {
    for (const [id, op] of Object.entries(O)) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'method-card'; b.dataset.method = id;
      const strong = document.createElement('strong');
      strong.textContent = op.name;
      const span = document.createElement('span');
      span.textContent = op.direction + ' · ' + (op.up ? 'up' : 'down');
      b.append(strong,span);
      $('method-grid').append(b);
      b.addEventListener('click', () => {
        selectOperation(id);
        document.querySelector('input[name=operation][value="'+id+'"]').focus();
      });
    }
  }
  function setLabels() {
    const op = O[state.operation], oz = state.model === 'oz';
    announce('amount-label', label(state.operation)+(state.mode==='raw'?' · raw units':''));
    announce('result-label','Modeled '+op.intent.toLowerCase());
    announce('direction', op.up ? '↗ Round up' : '↘ Round down');
    announce('x-axis','INPUT · RAW '+op.in.toUpperCase()+' UNITS');
    $('offset-box').hidden = !oz;
    $('share-digits').readOnly = oz;
    announce('model-hint',oz ? 'Virtual reserves: +1 raw asset, +10ⁿ raw shares. Share decimals = asset decimals + offset.' : 'Uses positive asset and share reserves as supplied.');
    $('method-grid').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed',String(b.dataset.method===state.operation)));
  }
  function fail(message, culprit) {
    if (culprit) $(culprit).setAttribute('aria-invalid','true');
    result = undefined;
    $('problem').hidden = false;
    announce('problem',message);
    announce('result','—');
    $('result').classList.remove('long-value');
    announce('result-raw','');
    $('scope').hidden = $('sliver').hidden = true;
    $('minus').disabled = $('plus').disabled = $('download').disabled = true;
  }
  function calculate(requestFocus) {
    const op = O[state.operation];
    const focusBefore = requestFocus ? document.activeElement?.dataset?.raw : null;
    keys.forEach(k => $(k).removeAttribute('aria-invalid'));
    state.model = $('model').value;
    setLabels();
    let on = 'asset-digits';
    try {
      state.asset = decimal(on,V.MAX_DECIMALS);
      if (state.model === 'oz') {
        on = 'offset'; state.offset = decimal(on,18);
        state.share = state.asset + state.offset;
        if (state.share > V.MAX_DECIMALS) throw new Error('Asset decimals plus offset must not exceed 36.');
        $('share-digits').value = state.share;
      } else {
        on = 'share-digits'; state.share = decimal(on,V.MAX_DECIMALS);
      }
      let reserves = {};
      for (const [field, unit] of Object.entries(fieldTypes)) {
        on = field;
        reserves[field] = V.parse($(field).value, state.mode==='raw'?0:state[unit]);
      }
      on = 'amount';
      const amount = V.parse($(on).value, state.mode==='raw'?0:state[op.in]);
      Object.assign(state,{ assets: String(reserves.assets), shares: String(reserves.shares) });
      state.inputs[op.in] = String(amount);
      on = '';
      const r = V.reserve(state.model,reserves.assets,reserves.shares,state.offset);
      const q = V.quote(state.operation,amount,r);
      result = { ...reserves, amount, r, q };
      $('problem').hidden = q.fits;
      announce('problem',q.fits ? '' : 'The modeled result exceeds uint256. It cannot be returned by an ERC-4626 method.');
      $('minus').disabled = amount === 0n;
      $('plus').disabled = amount === V.MAX;
      $('download').disabled = false;
      const shown = q.fits ? V.format(q.result,state[op.out]) : 'Out of range';
      $('result').classList.toggle('long-value',shown.length > 12);
      announce('result',q.fits ? shown+' '+op.out+(shown==='1'?'':'s') : shown);
      announce('result-raw',String(q.result)+' raw '+(q.result===1n?op.out:op.out+'s'));
      $('scope').hidden = $('sliver').hidden = false;
      drawPlot();
      if (focusBefore !== null) Array.from($('ticks').children).find(el => el.dataset.raw === focusBefore)?.focus({preventScroll:true});
      const part = V.scale(q.remainder,q.denominator)*100;
      let fractionLine;
      if (!q.remainder) fractionLine='Integer result · no remainder';
      else if (!q.result && amount) fractionLine='Positive input rounds to zero';
      else fractionLine=(op.up ? 'Rounded to the next raw unit' : 'Fractional raw unit discarded');
      announce('slice-text',fractionLine);
      announce('fraction',q.remainder ? 'Fraction: '+q.remainder+' / '+q.denominator+' raw unit' : 'Exact integer before rounding');
      announce('lo',String(q.floor)+' raw');
      announce('hi',String(q.floor+1n)+' raw');
      $('pin').style.left = part+'%';
    } catch(err) {
      const name = ({assets:'Total assets',shares:'Total shares',amount:label(state.operation),'asset-digits':'Asset decimals','share-digits':'Share decimals',offset:'OZ decimal offset'})[on];
      fail((name ? name+': ' : '') + err.message,on);
    }
  }

  function drawPlot() {
    const { amount, r } = result, op = O[state.operation], samples = V.sampleAmounts(amount);
    const left=40, step=80, top=10, base=135;
    const qs=samples.map(n=>V.quote(state.operation,n,r));
    const min=qs[0].floor, max=qs.at(-1).ceil, span=max-min;
    const yf=n=>base-(base-top)*V.scale(n-min,span);
    const ye=q=>base-(base-top)*V.scale(q.numerator-min*q.denominator,span*q.denominator);
    const x=i=>left+i*step;
    const exact=qs.map((q,i)=>(i?'L':'M')+x(i)+' '+ye(q)).join(' ');
    const stair=qs.map((q,i)=>(i?(op.up?'V'+yf(q.result)+' H'+x(i):'H'+x(i)+' V'+yf(q.result)):'M'+x(i)+' '+yf(q.result))).join(' ');
    const area=stair+' V'+base+' H'+left+' Z';
    const selected=samples.findIndex(n=>n===amount);
    const grid=Array.from({length:5},(_,i)=>'M'+left+' '+(top+(base-top)*i/4)+'H'+x(8)).concat(samples.map((_,i)=>'M'+x(i)+' '+top+'V'+base)).join(' ');
    $('plot').innerHTML='<path class="plot-grid" d="'+grid+'"/><path class="plot-area" d="'+area+'"/><path class="plot-cursor" d="M'+x(selected)+' '+top+' V'+base+'"/><path class="plot-exact" d="'+exact+'"/><path class="plot-step" d="'+stair+'"/><svg x="'+x(selected)+'" y="'+yf(qs[selected].result)+'" width="1" height="1" viewBox="0 0 1 1" overflow="visible"><circle cx="0" cy="0" r="4.5" fill="#d0f5a1" stroke="#14251f" stroke-width="1.4"/></svg>';
    $('ticks').replaceChildren(...samples.map((n,i)=>{
      const b=document.createElement('button');
      b.type='button'; b.dataset.raw=String(n); b.textContent=abbrev(n);
      const label='Input '+n+' raw '+op.in+(n===1n?'':'s')+', result '+qs[i].result+' raw '+op.out+(qs[i].result===1n?'':'s')+(qs[i].fits?'':' (out of range)');
      b.title = label;
      b.setAttribute('aria-label',label);
      b.setAttribute('aria-pressed',String(n===amount));
      b.addEventListener('click',()=>setAmount(n,true));
      return b;
    }));
    announce('spread','Y · '+abbrev(min)+' TO '+abbrev(max)+' RAW '+op.out.toUpperCase()+'S');
  }
  function selectOperation(next) {
    if (next===state.operation) return;
    requestID++;
    const old = O[state.operation], incoming=O[next];
    try { state.inputs[old.in]=String(V.parse($('amount').value,state.mode==='raw'?0:state[old.in])); } catch { /* Last valid value is kept for this direction. */ }
    state.operation=next;
    if (old.in!==incoming.in) $('amount').value=showField(BigInt(state.inputs[incoming.in]),incoming.in);
    document.querySelector('input[name=operation][value="'+next+'"]').checked = true;
    markPreset(null);
    calculate();
  }
  function setAmount(n,focus=false) {
    if (!isLive(n)||n<0n||n>V.MAX) return;
    requestID++;
    $('amount').value=showField(n,O[state.operation].in);
    markPreset(null);
    calculate(focus);
  }
  function switchUnits(next) {
    if (state.mode===next) return;
    requestID++;
    const fields = { ...fieldTypes, amount: O[state.operation].in };
    let pending={}, on='';
    try {
      for (const [field,unit] of Object.entries(fields)) {
        on = field;
        pending[field]=V.parse($(field).value,state.mode==='raw'?0:state[unit]);
      }
    } catch {
      $(state.mode).checked=true;
      announce('file-status','Correct '+({assets:'total assets',shares:'total shares',amount:'the operation amount'})[on]+' before changing units.');
      $(on).focus();
      return;
    }
    state.mode=next;
    $(next).checked=true;
    for (const [field,unit] of Object.entries(fields)) $(field).value=showField(pending[field],unit);
    $('file-status').textContent='';
    markPreset(null);
    calculate();
  }

  renderMethods();
  $('presets').addEventListener('click',e=>{
    const id=e.target.closest('button')?.dataset.preset;
    if (Object.hasOwn(V.PRESETS,id)) { requestID++; setup(V.PRESETS[id],id); }
  });
  $('reset').addEventListener('click',()=>{requestID++;setup(V.PRESETS.steps,'steps');});
  $('operations').addEventListener('change',e=>selectOperation(e.target.value));
  ['raw','tokens'].forEach(id=>$(id).addEventListener('change',()=>switchUnits(id)));
  keys.forEach(id=>$(id).addEventListener(id==='model'?'change':'input',()=>{
    requestID++;
    markPreset(null);
    $('file-status').textContent='';
    calculate();
  }));
  $('minus').addEventListener('click',()=>{ if (result) setAmount(result.amount-1n); });
  $('plus').addEventListener('click',()=>{ if (result) setAmount(result.amount+1n); });
  $('amount').addEventListener('keydown',e=>{
    if (result&&(e.key==='ArrowUp'||e.key==='ArrowDown')) {
      e.preventDefault(); setAmount(result.amount+(e.key==='ArrowUp'?1n:-1n));
    }
  });
  $('download').addEventListener('click',()=>{
    if(!result) return;
    const payload=JSON.stringify(V.fixture({...state,...result},result.q),null,2)+'\n';
    const a=document.createElement('a');
    const url=URL.createObjectURL(new Blob([payload],{type:'application/json'}));
    a.href=url; a.download='vault-vernier-'+state.operation+'.json';
    a.click(); setTimeout(()=>URL.revokeObjectURL(url),1000);
    announce('file-status','Fixture prepared. Check your browser’s downloads.');
  });
  $('import').addEventListener('click',()=>$('open-file').click());
  $('open-file').addEventListener('change',async e=>{
    const file=e.target.files?.[0], thisRequest=++requestID;
    e.target.value='';
    if (!file) return;
    try {
      if (file.size > 16384) throw new Error('Fixture exceeds 16 KiB.');
      const s=V.readFixture(JSON.parse(await file.text()));
      if (thisRequest!==requestID) return;
      setup(s,null); announce('file-status','Fixture loaded and expected result verified.');
    } catch(err) {
      if (thisRequest===requestID) announce('file-status',err instanceof SyntaxError?'Could not read this JSON fixture. Nothing was imported.':err.message);
    }
  });
  setup(V.PRESETS.steps,'steps');
})();
