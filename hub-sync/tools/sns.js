(function(){
'use strict';
/* Subscribe & Save batch cancel — v9
   ==================================
   v1–v8 all shared one assumption: that Amazon's Edit popover closes when
   you ask it to. It does not always, and when it lingers the next item
   reads the PREVIOUS subscription's cancel link. v8 detected that and
   halted; it still could not cancel item 2.

   v9 stops relying on the popover closing:

     1. Between items the popover/panel nodes are REMOVED from the DOM,
        not politely dismissed, and the removal is verified before the
        next Edit is touched.
     2. Every step is checked against the subscriptionId read from the
        cancel link. The same id twice is treated as a stale read and
        retried from a clean page, never counted.
     3. Safe mode reloads the page between items. A fresh page cannot be
        stale, so nothing can be skipped. The queue survives the reload
        and the run picks itself back up.
     4. The run counts the subscriptions before and after and reports the
        difference, so "4 selected, 1 actually gone" is visible instead of
        being reported as success.
     5. Every step is written to a log you can copy and send back.

   Nothing is decorated on the grid except one pseudo-element per tile
   (no layout change), and there is no MutationObserver anywhere.       */

var VER='v9';
if(window.__snsV9loaded){ return; }
window.__snsV9loaded=true;

var PANEL_ID='__sns_panel';
var RUN_KEY='__sns_run';

var SEL={
  tile:'[class*="clickableTile"]',
  title:'[class*="singleLineTitle"]',
  popover:'.a-popover-modal',
  cancelLink:'a[class*="t-action-type-CANCEL"]',
  panel:'.actionPanel',
  reason:'select#sns-cancellation-dropdown',
  submit:'input.a-button-input[type="submit"]'
};
var OPEN_SEL='.a-popover-modal,.actionPanel';
var KILL_SEL='.a-popover-modal,.a-popover-wrapper,.a-popover-backdrop,.a-modal-scroller>.a-popover';

var WAVE_MS=750, STEP_WAIT=15000, AFTER_SUBMIT=9000, GAP=1300, SETTLE=6;

var A=function(n){ return Array.prototype.slice.call(n||[]); };
var X=function(e){ return e?(e.textContent||'').replace(/\s+/g,' ').trim():''; };
var V=function(e){ return !!e && (e.offsetParent!==null || (e.getClientRects&&e.getClientRects().length>0)); };
var W=function(ms){ return new Promise(function(r){ setTimeout(r,ms); }); };
var TL=function(){ return A(document.querySelectorAll(SEL.tile)); };
var TI=function(t){ return X(t.querySelector(SEL.title)); };
function esc(s){ return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];}); }
function until(fn,ms){
  var t0=Date.now();
  return new Promise(function(res){
    (function p(){ var v=null; try{ v=fn(); }catch(e){}
      if(v) return res(v);
      if(Date.now()-t0>ms) return res(null);
      setTimeout(p,300); })();
  });
}
function schedOf(t){
  var m=(t.textContent||'').match(/(\d+)\s*units?\s+every\s+(\d+\s*[A-Za-z]+)/i);
  return m ? (m[1]+' units every '+m[2]) : '';
}
function sigOf(t){ return TI(t)+' || '+schedOf(t); }
function shortSig(s){ return String(s||'').split(' || ')[0].slice(0,46); }

/* ---------------- run state (survives reloads) ---------------- */
/* Safe mode reloads between items, so the queue, the log and the counts
   have to live outside the page. sessionStorage is per-tab, which is
   exactly the scope we want. */
function loadRun(){
  try{ var s=sessionStorage.getItem(RUN_KEY); return s?JSON.parse(s):null; }catch(e){ return null; }
}
function saveRun(r){
  try{ sessionStorage.setItem(RUN_KEY, JSON.stringify(r)); }catch(e){}
}
function clearRun(){ try{ sessionStorage.removeItem(RUN_KEY); }catch(e){} }

var LOG=[];
var T0=Date.now();
function log(msg){
  var line='['+((Date.now()-T0)/1000).toFixed(1)+'s] '+msg;
  LOG.push(line);
  if(LOG.length>900) LOG.splice(0,200);
  var el=document.getElementById('__sns_log');
  if(el){ el.textContent=LOG.slice(-40).join('\n'); el.scrollTop=el.scrollHeight; }
}

/* One indirection so the reload can be driven by the test harness as well
   as by the browser; in the browser it is a plain location.reload(). */
function reloadPage(){
  if(typeof window.__snsReload==='function') return window.__snsReload();
  location.reload();
}

/* ---------------- state ---------------- */
var scanning=false, working=false, stop=false, doneIds={};

/* ---------------- hard clean ----------------
   The heart of the fix. Ask nicely first - Amazon's own close path keeps
   its internal bookkeeping straight - then, if anything is still visible,
   take the nodes out of the document and undo the scroll lock it leaves
   behind. Verified, not assumed. */
async function hardClean(why){
  for(var i=0;i<12;i++){
    var open=A(document.querySelectorAll(OPEN_SEL)).filter(V);
    if(!open.length){
      if(i) log('clean: page clear after '+i+' attempt(s)');
      return true;
    }
    if(i===0) log('clean: '+open.length+' panel(s) open'+(why?' ('+why+')':'')+' — closing');

    /* polite */
    [document,document.body].forEach(function(n){
      try{ n.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',keyCode:27,which:27,bubbles:true})); }catch(e){}
    });
    A(document.querySelectorAll(
      '.a-popover-modal .a-button-close,.a-popover .a-button-close,'
      +'[data-action="a-popover-close"],.a-popover-header .a-button-close,'
      +'button[aria-label="Close"],[aria-label="Close dialogue"],[aria-label="Close dialog"]'))
      .filter(V).forEach(function(b){ try{ b.click(); }catch(e){} });
    await W(450);

    /* forceful, from the third attempt on */
    if(i>=2){
      var killed=0;
      A(document.querySelectorAll(KILL_SEL)).forEach(function(n){
        try{ n.remove(); killed++; }catch(e){}
      });
      A(document.querySelectorAll(SEL.panel)).forEach(function(n){
        var host=n.closest ? n.closest('.a-popover-modal,.a-popover-wrapper') : null;
        try{ (host||n).remove(); killed++; }catch(e){}
      });
      if(killed) log('clean: removed '+killed+' leftover node(s) from the page');
      unlockScroll();
      await W(300);
    }
  }
  log('clean: FAILED — something is still open');
  return false;
}
/* Amazon locks the page behind a modal; if we removed the modal ourselves
   we have to put scrolling back or the next item can never be reached. */
function unlockScroll(){
  try{
    var h=document.documentElement, b=document.body;
    ['a-modal-scroller','a-ember-modal-open','a-no-scroll'].forEach(function(c){
      h.classList.remove(c); b.classList.remove(c);
    });
    [h,b].forEach(function(n){
      if(n.style){ n.style.overflow=''; n.style.position=''; n.style.top=''; n.style.height=''; }
    });
  }catch(e){}
}

/* ---------------- load everything ---------------- */
async function loadAll(label){
  var last=-1, stable=0, waves=0, total=0;
  if(document.hidden) log('WARNING: this tab is in the background — Amazon stops loading more items. Keep the tab visible.');
  while(!stop && waves<400){
    total=TL().length;
    if(total===last){ stable++; } else { stable=0; last=total; }
    status((label||'Loading all… ')+total+' subscriptions'+(stable?' (settling '+stable+'/'+SETTLE+')':''));
    if(stable>=SETTLE) break;
    window.scrollTo(0, document.documentElement.scrollHeight);
    waves++;
    await W(WAVE_MS);
  }
  window.scrollTo(0,0);
  log('loaded '+total+' subscriptions');
  return total;
}

async function scan(){
  if(scanning||working) return;
  scanning=true; stop=false; picked={}; updateCount();
  var total=await loadAll();
  if(stop){ scanning=false; status('Stopped. '+total+' loaded.'); return; }
  status('Marking tiles…');
  await new Promise(function(res){ decorate(res); });
  scanning=false;
  status(TL().length+' loaded. Click any tile to mark it for cancelling.');
}

/* ---------------- find a tile by signature ---------------- */
async function findTile(sig){
  var t=TL().filter(function(x){ return sigOf(x)===sig && !x.__snsDone; })[0];
  if(t) return t;
  var tries=0;
  while(!t && tries<40 && !stop){
    window.scrollBy(0, Math.round(window.innerHeight*0.85));
    if(window.scrollY+window.innerHeight>=document.documentElement.scrollHeight-4) window.scrollTo(0,0);
    await W(WAVE_MS);
    t=TL().filter(function(x){ return sigOf(x)===sig && !x.__snsDone; })[0];
    tries++;
  }
  return t||null;
}

/* ---------------- cancel one ----------------
   Returns {ok, note, id, fatal}. Every return path is logged. */
async function cancelOne(sig, reasonText, dry){
  var rec={ok:false, note:'', id:null, fatal:false};
  log('--- item: '+shortSig(sig));

  if(!(await hardClean('before opening Edit'))){
    rec.note='a leftover Amazon panel could not be cleared — stopped rather than risk cancelling the wrong item';
    rec.fatal=true; return rec;
  }

  var tile=await findTile(sig);
  if(!tile){ rec.note='could not find this item on the page'; log('  tile not found'); return rec; }

  var edit=A(tile.querySelectorAll('[role="button"],a,button'))
    .filter(function(e){ return /^(edit|bearbeiten|ändern|modifier|modifica|modificare|editar|modificar)$/i.test(X(e)); })[0];
  if(!edit){ rec.note='no Edit control on the tile'; log('  no Edit control'); return rec; }

  /* Two attempts: a stale read on the first is recoverable, because the
     second one starts from a page we have just emptied ourselves. */
  var link=null, lastId=null;
  for(var attempt=1; attempt<=2; attempt++){
    log('  opening Edit (attempt '+attempt+')');
    try{ edit.click(); }catch(e){ log('  Edit click threw: '+e.message); }

    link=await until(function(){
      var ps=A(document.querySelectorAll(SEL.popover)).filter(V);
      for(var i=ps.length-1;i>=0;i--){
        var a=ps[i].querySelector(SEL.cancelLink);
        if(a&&V(a)) return a;
      }
      return null;
    },STEP_WAIT);

    if(!link){ log('  Edit panel did not open'); await hardClean('Edit never opened'); continue; }

    lastId=idOf(link);
    log('  subscriptionId '+(lastId||'(none in link)'));

    if(lastId && doneIds[lastId]){
      log('  that id was already cancelled in this run — stale panel, clearing and retrying');
      await hardClean('stale panel');
      link=null;
      continue;
    }
    break;
  }

  if(!link){
    rec.note = lastId ? 'the page kept showing the previous subscription — not cancelled, nothing assumed'
                      : 'Edit panel did not open';
    rec.fatal=true; return rec;
  }
  rec.id=lastId;

  log('  clicking Cancel subscription');
  try{ link.click(); }catch(e){ log('  cancel link click threw: '+e.message); }

  var p2=await until(function(){
    var p=A(document.querySelectorAll(SEL.panel)).filter(V).pop();
    return (p&&p.querySelector(SEL.submit))?p:null;
  },STEP_WAIT);
  if(!p2){ log('  confirmation step never appeared'); await hardClean('no confirmation'); rec.note='confirmation did not open'; return rec; }

  /* The confirmation must belong to the id we read a moment ago. */
  var pid=idIn(p2);
  if(pid && rec.id && pid!==rec.id){
    log('  MISMATCH: confirmation is for '+pid+', expected '+rec.id);
    await hardClean('id mismatch');
    rec.note='the confirmation shown was for a different subscription — nothing submitted';
    rec.fatal=true; return rec;
  }
  log('  confirmation open'+(pid?' for '+pid:''));

  if(reasonText){
    var s=p2.querySelector(SEL.reason);
    if(s){
      var o=A(s.options).filter(function(x){ return X(x)===reasonText; })[0];
      if(o){ s.value=o.value; s.dispatchEvent(new Event('change',{bubbles:true})); log('  reason set'); }
    }
  }

  if(dry){
    await hardClean('end of dry run step');
    tile.__snsDone=true;
    rec.ok=true; rec.note='dry run — reached the confirmation, submitted nothing';
    log('  DRY RUN: stopped before submitting');
    return rec;
  }

  log('  submitting');
  try{ p2.querySelector(SEL.submit).click(); }catch(e){ log('  submit click threw: '+e.message); }
  await W(AFTER_SUBMIT);

  var stillOpen=A(document.querySelectorAll(SEL.panel)).filter(V).length;
  log('  after submit: '+stillOpen+' panel(s) still visible');
  var clean=await hardClean('after submit');
  tile.__snsDone=true;

  if(stillOpen && !clean){
    rec.note='submitted but Amazon\'s panel would not clear — check this one by hand';
    rec.fatal=true; return rec;
  }
  if(rec.id) doneIds[rec.id]=1;
  rec.ok=true; rec.note='cancelled';
  log('  OK');
  return rec;
}
function idOf(link){
  try{ return new URL(link.getAttribute('href'),location.origin).searchParams.get('subscriptionId'); }
  catch(e){ return null; }
}
/* Pull a subscriptionId out of the confirmation step however Amazon
   happens to carry it - hidden input, form action, or any link. */
function idIn(node){
  try{
    var inp=node.querySelector('input[name*="subscriptionId" i],input[name*="subscription_id" i]');
    if(inp&&inp.value) return inp.value;
    var f=node.querySelector('form[action*="subscriptionId"]');
    if(f) return new URL(f.getAttribute('action'),location.origin).searchParams.get('subscriptionId');
    var a=node.querySelector('[href*="subscriptionId"]');
    if(a) return new URL(a.getAttribute('href'),location.origin).searchParams.get('subscriptionId');
    var m=(node.innerHTML||'').match(/subscriptionId["'=:\s]+([A-Za-z0-9_\-]{8,})/);
    return m?m[1]:null;
  }catch(e){ return null; }
}

/* ---------------- the run ---------------- */
function queueFromSelection(){
  var jobs=[];
  TL().forEach(function(t){
    if(t.__snsKey && picked[t.__snsKey]) jobs.push({sig:sigOf(t), title:TI(t)});
  });
  return jobs;
}

async function startRun(dry){
  if(scanning||working) return;
  var jobs=queueFromSelection();
  if(!jobs.length){ status('Nothing selected.'); return; }
  if(!dry && !(await confirmPanel(jobs))) return;

  var safe=!dry && document.getElementById('__sns_safe').checked;
  var reasonText=(document.getElementById('__sns_reason')||{}).value||'';
  var total=TL().length;

  var run={
    mode: dry?'dry':(safe?'safe':'fast'),
    queue: jobs,
    results: [],
    reason: reasonText,
    totalBefore: total,
    log: LOG.slice(),
    started: Date.now()
  };
  log('run starting: '+jobs.length+' item(s), mode '+run.mode+', '+total+' subscriptions on the page');

  if(run.mode==='safe'){ saveRun(run); await step(run); }
  else { await straightThrough(run); }
}

/* Fast / dry: one page, everything in sequence. */
async function straightThrough(run){
  working=true; stop=false;
  for(var i=0;i<run.queue.length && !stop;i++){
    status((run.mode==='dry'?'Dry run ':'Cancelling ')+(i+1)+' of '+run.queue.length+'…');
    var rec=await cancelOne(run.queue[i].sig, run.reason, run.mode==='dry');
    run.results.push({sig:run.queue[i].sig, ok:rec.ok, note:rec.note});
    if(rec.fatal){
      for(var j=i+1;j<run.queue.length;j++)
        run.results.push({sig:run.queue[j].sig, ok:false, note:'not attempted — run stopped to avoid guessing'});
      log('run stopped early: '+rec.note);
      break;
    }
    await W(GAP);
  }
  working=false;
  picked={}; decorate();
  if(run.mode==='dry'){ clearRun(); report(run,null); return; }
  /* Amazon's list only updates on a page load, so the honest count has to
     be taken after one. Without this, a perfect run reports as a failure. */
  run.finishing=true; run.log=LOG.slice(); saveRun(run);
  log('run done — reloading once to count what is actually gone');
  status('Reloading to check what actually went…');
  await W(1200); reloadPage();
}

/* Safe: one item per page load. The page we come back to is brand new,
   so there is nothing left over to mistake for the next subscription. */
async function step(run){
  working=true; stop=false;
  var i=run.results.length;
  openPanel();
  status('Safe mode — item '+(i+1)+' of '+run.queue.length+'. The page will reload between items.');
  await loadAll('Finding item '+(i+1)+'… ');
  var rec=await cancelOne(run.queue[i].sig, run.reason, false);
  run.results.push({sig:run.queue[i].sig, ok:rec.ok, note:rec.note});
  run.log=LOG.slice();
  working=false;

  var halt=rec.fatal;
  if(halt){
    for(var j=run.results.length;j<run.queue.length;j++)
      run.results.push({sig:run.queue[j].sig, ok:false, note:'not attempted — run stopped to avoid guessing'});
  }
  if(run.results.length>=run.queue.length || halt){
    run.finishing=true; saveRun(run);
    log('last item done — reloading once more to count what is left');
    await W(900); reloadPage();
    return;
  }
  saveRun(run);
  status('Item '+run.results.length+' done. Reloading for the next one…');
  log('reloading for item '+(run.results.length+1));
  await W(1200);
  reloadPage();
}

function report(run, after){
  var ok=run.results.filter(function(r){ return r.ok; }).length;
  var bad=run.results.filter(function(r){ return !r.ok; });
  var dry=run.mode==='dry';

  var h='<div style="font-weight:700;margin-bottom:5px">'+(dry?'Dry run complete':'Finished')+'</div>'
    +'<div>'+ok+' of '+run.results.length+(dry?' reached the confirmation':' reported as cancelled')+'.</div>';

  if(after!=null){
    var gone=run.totalBefore-after;
    var good=(gone===ok);
    h+='<div style="margin-top:6px;padding:7px 9px;border-radius:6px;font-weight:600;'
      +(good?'background:#eaf6ea;color:#1a7f37':'background:#fdecea;color:#b12704')+'">'
      +'Amazon\'s list: '+run.totalBefore+' &rarr; '+after+' ('+(gone>=0?'−':'+')+Math.abs(gone)+')'
      +(good?' — matches.':' — expected −'+ok+'. '+(gone<ok?'Some did not actually cancel.':'More went than expected.'))
      +'</div>';
  }
  if(bad.length){
    h+='<div style="color:#b00;font-weight:600;margin-top:6px">'+bad.length+' not done:</div>'
      +'<ul style="margin:3px 0 0 15px;padding:0">'
      +bad.map(function(r){ return '<li>'+esc(shortSig(r.sig))+' — '+esc(r.note)+'</li>'; }).join('')
      +'</ul>';
  }
  h+='<div style="margin-top:8px"><button id="__sns_copy" style="padding:6px 10px;border:1px solid #888;'
    +'background:#fff;border-radius:6px;cursor:pointer;font-size:12px;font-weight:600">Copy the log</button>'
    +' <span id="__sns_copied" style="font-size:11px;color:#1a7f37"></span></div>';

  var b=document.getElementById('__sns_report');
  if(!b){ openPanel(); b=document.getElementById('__sns_report'); }
  b.innerHTML=h; b.style.display='block';
  var cp=document.getElementById('__sns_copy');
  if(cp) cp.onclick=function(){
    var text=(run.log||LOG).concat(LOG).filter(function(v,i,a){ return a.indexOf(v)===i; }).join('\n');
    try{
      navigator.clipboard.writeText(text);
      document.getElementById('__sns_copied').textContent='copied';
    }catch(e){
      var ta=document.createElement('textarea');
      ta.value=text; document.body.appendChild(ta); ta.select();
      try{ document.execCommand('copy'); document.getElementById('__sns_copied').textContent='copied'; }catch(e2){}
      ta.remove();
    }
  };
  status('');
}

function confirmPanel(jobs){
  return new Promise(function(res){
    var box=document.getElementById('__sns_confirm');
    var counts={};
    jobs.forEach(function(j){ counts[j.sig]=(counts[j.sig]||0)+1; });
    box.innerHTML='<div style="font-weight:700;color:#b12704;margin-bottom:6px">Cancel '+jobs.length+' subscription(s)?</div>'
      +'<div style="max-height:130px;overflow:auto;border:1px solid #eee;border-radius:6px;padding:6px 8px;margin-bottom:8px;font-size:12px">'
      +Object.keys(counts).map(function(s){ return counts[s]+' × '+esc(shortSig(s)); }).join('<br>')
      +'</div><div style="font-size:12px;color:#555;margin-bottom:9px">Permanent. You lose the Subscribe &amp; Save discount on these.</div>'
      +'<div style="display:flex;gap:8px"><button id="__sns_no" style="flex:1;padding:9px;border:1px solid #888;background:#fff;border-radius:6px;cursor:pointer;font-weight:600">Back</button>'
      +'<button id="__sns_yes" style="flex:2;padding:9px;border:0;background:#b12704;color:#fff;border-radius:6px;cursor:pointer;font-weight:700">Yes, cancel '+jobs.length+'</button></div>';
    box.style.display='block';
    document.getElementById('__sns_no').onclick=function(){ box.style.display='none'; res(false); };
    document.getElementById('__sns_yes').onclick=function(){ box.style.display='none'; res(true); };
  });
}

/* ---------------- on-tile selection ---------------- */
var STYLE_ID='__sns_style';
function ensureStyle(){
  if(document.getElementById(STYLE_ID)) return;
  var st=document.createElement('style');
  st.id=STYLE_ID;
  st.textContent=
     '[data-sns]{position:relative!important;cursor:pointer}'
    +'[data-sns]::after{content:"CANCEL";position:absolute;top:5px;right:5px;z-index:9;'
    +'padding:4px 9px;border-radius:5px;font:700 11px/1.2 Arial,sans-serif;letter-spacing:.4px;'
    +'background:rgba(255,255,255,.96);color:#666;border:1.5px solid #999;pointer-events:none}'
    +'[data-sns]:hover::after{border-color:#b12704;color:#b12704}'
    +'[data-sns]:hover{box-shadow:0 0 0 2px #f3b8ac inset}'
    +'[data-sns="1"]{box-shadow:0 0 0 4px #b12704 inset;background:#fff4f1!important}'
    +'[data-sns="1"]::after{content:"\\2713 CANCELLING";background:#b12704;color:#fff;border-color:#b12704}';
  (document.head||document.documentElement).appendChild(st);
}

var picked={};
function decorate(done){
  ensureStyle(); installClick();
  var all=TL(), i=0, seen={};
  (function slice(){
    var end=Math.min(i+60, all.length);
    for(;i<end;i++){
      var t=all[i], s=sigOf(t);
      seen[s]=(seen[s]||0)+1;
      t.__snsKey=s+' #'+seen[s];
      var on=picked[t.__snsKey]?'1':'0';
      if(t.getAttribute('data-sns')!==on) t.setAttribute('data-sns',on);
    }
    if(i<all.length) return requestAnimationFrame(slice);
    updateCount();
    if(done) done();
  })();
}
var clickHandler=null;
function installClick(){
  if(clickHandler) return;
  clickHandler=function(e){
    var t=e.target && e.target.closest ? e.target.closest('[data-sns]') : null;
    if(!t || !t.__snsKey) return;
    var el=e.target, hops=0;
    while(el && el!==t && hops<6){
      if(/^(edit|bearbeiten|ändern|modifier|modifica|modificare|editar|modificar)$/i.test((el.textContent||'').trim())) return;
      el=el.parentElement; hops++;
    }
    e.stopPropagation(); e.preventDefault();
    if(picked[t.__snsKey]) delete picked[t.__snsKey]; else picked[t.__snsKey]=true;
    t.setAttribute('data-sns', picked[t.__snsKey]?'1':'0');
    updateCount();
  };
  document.addEventListener('click', clickHandler, true);
}
function updateCount(){
  var n=Object.keys(picked).length;
  var c=document.getElementById('__sns_sel'); if(c) c.textContent=n;
  var tot=document.getElementById('__sns_tot'); if(tot) tot.textContent=TL().length;
}
function selectAll(on){
  var seen={};
  TL().forEach(function(t){
    var s=sigOf(t); seen[s]=(seen[s]||0)+1;
    var k=s+' #'+seen[s];
    t.__snsKey=k;
    if(on) picked[k]=true; else delete picked[k];
    t.setAttribute('data-sns', on?'1':'0');
  });
  updateCount();
}
function clearTiles(){
  var st=document.getElementById(STYLE_ID); if(st) st.remove();
  if(clickHandler){ document.removeEventListener('click', clickHandler, true); clickHandler=null; }
  A(document.querySelectorAll('[data-sns]')).forEach(function(t){ t.removeAttribute('data-sns'); });
}

var REASONS=['','I already have more than I need','I no longer use this product',
  'I want a different flavour/brand/scent','I need it sooner',
  'This product is regularly out of stock','This product is too expensive',
  'This was created by accident','I don\'t like subscribing'];

/* ---------------- panel ---------------- */
function status(s){ var e=document.getElementById('__sns_status'); if(e) e.textContent=s; }

function openPanel(){
  if(document.getElementById(PANEL_ID)) return document.getElementById(PANEL_ID);
  var P=document.createElement('div');
  P.id=PANEL_ID;
  P.style.cssText='position:fixed;right:16px;bottom:16px;z-index:2147483647;background:#fff;color:#111;'
    +'border:2px solid #232f3e;border-radius:12px;padding:15px 16px;width:400px;'
    +'box-shadow:0 10px 36px rgba(0,0,0,.3);font:13px/1.5 Arial,Helvetica,sans-serif';
  P.innerHTML=
    '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:9px">'
    +'<strong style="font-size:15px">Cancel Subscriptions <span style="font-weight:400;color:#888;font-size:12px">'+VER+'</span></strong>'
    +'<button id="__sns_x" style="background:none;border:0;font-size:22px;line-height:1;cursor:pointer;color:#666">&times;</button></div>'
    +'<div style="font-size:12px;color:#555;margin-bottom:9px">Load the list, click the tiles you want gone, then Cancel. '
    +'Counts are checked at the end, so a miss cannot look like a success.</div>'
    +'<div style="display:flex;gap:6px;margin-bottom:9px">'
    +'<button id="__sns_scan" style="flex:1;padding:7px 12px;border:1px solid #232f3e;background:#fff;border-radius:6px;cursor:pointer;font-weight:700">Load all</button>'
    +'<button id="__sns_stop" style="padding:7px 10px;border:1px solid #bbb;background:#fff;border-radius:6px;cursor:pointer">Stop</button></div>'
    +'<div style="background:#f6f6f6;border-radius:8px;padding:9px 11px;margin-bottom:9px;font-size:13px">'
    +'<strong id="__sns_sel">0</strong> marked of <strong id="__sns_tot">0</strong> loaded</div>'
    +'<div style="display:flex;gap:6px;margin-bottom:9px">'
    +'<button id="__sns_all" style="flex:1;padding:7px;font-size:12px;font-weight:600;border:1px solid #888;background:#fff;border-radius:6px;cursor:pointer">Mark all</button>'
    +'<button id="__sns_none" style="flex:1;padding:7px;font-size:12px;font-weight:600;border:1px solid #888;background:#fff;border-radius:6px;cursor:pointer">Clear</button></div>'
    +'<select id="__sns_reason" style="width:100%;padding:6px;margin-bottom:7px;font-size:12px">'
    +REASONS.map(function(r){ return '<option value="'+esc(r)+'">'+(r?esc(r):'Reason (optional)')+'</option>'; }).join('')
    +'</select>'
    +'<label style="display:flex;gap:7px;align-items:flex-start;font-size:12px;color:#333;margin-bottom:9px">'
    +'<input type="checkbox" id="__sns_safe" checked style="margin-top:3px">'
    +'<span><strong>Safe mode</strong> — reload the page between each one. Slower, but a fresh page '
    +'cannot show a leftover panel, so nothing gets skipped.</span></label>'
    +'<div style="display:flex;gap:8px">'
    +'<button id="__sns_dry" style="flex:1;padding:10px;border:2px solid #232f3e;background:#fff;color:#232f3e;border-radius:7px;cursor:pointer;font-weight:700">Dry run</button>'
    +'<button id="__sns_go" style="flex:1;padding:10px;border:0;background:#b12704;color:#fff;border-radius:7px;cursor:pointer;font-weight:700">Cancel</button></div>'
    +'<div id="__sns_confirm" style="display:none;margin-top:11px;padding-top:11px;border-top:2px solid #b12704"></div>'
    +'<div id="__sns_status" style="margin-top:8px;font-size:12px;color:#333"></div>'
    +'<div id="__sns_report" style="display:none;margin-top:9px;padding-top:9px;border-top:1px solid #eee;font-size:12px;max-height:200px;overflow:auto"></div>'
    +'<div style="margin-top:8px"><a href="#" id="__sns_logt" style="font-size:11px;color:#0066c0">show log</a>'
    +'<pre id="__sns_log" style="display:none;margin:5px 0 0;padding:7px;background:#111;color:#9f9;'
    +'font:10px/1.35 Menlo,Consolas,monospace;border-radius:6px;max-height:150px;overflow:auto;white-space:pre-wrap"></pre></div>';
  document.body.appendChild(P);

  document.getElementById('__sns_x').onclick=function(){ stop=true; clearRun(); clearTiles(); P.remove(); };
  document.getElementById('__sns_all').onclick=function(){ selectAll(true); };
  document.getElementById('__sns_none').onclick=function(){ selectAll(false); };
  document.getElementById('__sns_scan').onclick=function(){ scan(); };
  document.getElementById('__sns_stop').onclick=function(){ stop=true; status('Stopping…'); };
  document.getElementById('__sns_dry').onclick=function(){ startRun(true); };
  document.getElementById('__sns_go').onclick=function(){ startRun(false); };
  document.getElementById('__sns_logt').onclick=function(e){
    e.preventDefault();
    var p=document.getElementById('__sns_log');
    p.style.display = p.style.display==='none' ? 'block' : 'none';
    this.textContent = p.style.display==='none' ? 'show log' : 'hide log';
    p.textContent=LOG.slice(-40).join('\n');
  };
  updateCount();
  status('Press Load all, then click the tiles you want cancelled.');
  return P;
}

/* ---------------- resume after a safe-mode reload ---------------- */
async function resumeIfPending(){
  var run=loadRun();
  if(!run) return false;
  if(run.mode!=='safe' && !run.finishing){ clearRun(); return false; }
  LOG=(run.log||[]).slice();
  openPanel();
  document.getElementById('__sns_log').textContent=LOG.slice(-40).join('\n');
  if(run.finishing){
    log('final count check');
    status('Counting what is left…');
    await loadAll('Re-counting… ');
    var after=TL().length;
    clearRun();
    report(run, after);
    return true;
  }
  log('resuming after reload — '+run.results.length+' of '+run.queue.length+' done');
  await step(run);
  return true;
}

/* ---------------- entry points ---------------- */
window.__snsOpen=function(){ openPanel(); };
window.__snsTest={ hardClean:hardClean, cancelOne:cancelOne, idIn:idIn, idOf:idOf,
                   sigOf:sigOf, doneIds:doneIds, log:function(){ return LOG; } };

resumeIfPending();
})();
