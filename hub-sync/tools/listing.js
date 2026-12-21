(function(){
'use strict';
/* Add to Inventory — v1
   =====================
   Takes the flat-file tab out of the Amazon Master Purchase Sheet and puts
   it on Seller Central's Add Products via Upload form.

   Why it works this way:

   - Amazon's documented upload format is tab-delimited .txt (the .xlsm is
     only the editing template), so the file is plain text and can be built
     here with no spreadsheet library.
   - The header block is taken VERBATIM from what you paste. Your sheet
     already carries the real Listing Loader header rows, validated against
     Amazon's own template, so nothing about the format is reconstructed or
     guessed here.
   - Copying a range out of Google Sheets puts tab-delimited text on the
     clipboard, which is exactly the file format. The paste IS the file.

   The tool refuses to act on anything it cannot see. It names the file
   input, the file-type menu and the Upload button it matched, and if it
   cannot find them it says so instead of clicking hopefully.           */

var VER='v1';
if(window.__ilLoaded){ return; }
window.__ilLoaded=true;

var PANEL_ID='__il_panel';

/* attribute names in the current UK add-offer Listing Loader */
var ATTR={
  sku:    'contribution_sku#1.value',
  asin:   'merchant_suggested_asin#1.value',
  action: '::record_action',
  cond:   'condition_type#1.value',
  chan:   'fulfillment_availability#1.fulfillment_channel_code'
};
var PRICE_RE=/^purchasable_offer.*value_with_tax$/;
var HDR_MARKERS=[ATTR.sku, ATTR.asin, ATTR.action];

var A=function(n){ return Array.prototype.slice.call(n||[]); };
var X=function(e){ return e?(e.textContent||'').replace(/\s+/g,' ').trim():''; };
var V=function(e){ return !!e && (e.offsetParent!==null || (e.getClientRects&&e.getClientRects().length>0)); };
var W=function(ms){ return new Promise(function(r){ setTimeout(r,ms); }); };
function esc(s){ return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];}); }

var LOG=[], T0=Date.now();
function log(m){
  LOG.push('['+((Date.now()-T0)/1000).toFixed(1)+'s] '+m);
  var el=document.getElementById('__il_log');
  if(el){ el.textContent=LOG.slice(-40).join('\n'); el.scrollTop=el.scrollHeight; }
}

/* ================= parsing ================= */
/* Returns everything known about a paste, including why rows were rejected.
   Nothing is silently dropped: every input line ends up either in the
   header block, in rows, or in skipped with a reason. */
function parsePaste(text){
  var out={ ok:false, problem:'', headerLines:[], attrs:[], col:{}, rows:[], skipped:[],
            exampleLine:null, templateType:'' };
  var raw=String(text==null?'':text).replace(/\r\n/g,'\n').replace(/\r/g,'\n').split('\n');
  while(raw.length && !raw[raw.length-1].trim()) raw.pop();
  if(!raw.length){ out.problem='Nothing pasted.'; return out; }

  var lines=raw.map(function(l){ return l.split('\t'); });

  /* the attribute-name row is the one carrying the real field names */
  var hdr=-1;
  for(var i=0;i<lines.length;i++){
    var cells=lines[i].map(function(c){ return String(c||'').trim(); });
    var hits=HDR_MARKERS.filter(function(m){ return cells.indexOf(m)!==-1; }).length;
    if(hits>=2){ hdr=i; break; }
  }
  if(hdr===-1){
    out.problem='This does not look like the flat-file tab — none of the Listing Loader '
      +'field names (contribution_sku#1.value, merchant_suggested_asin#1.value) are in it. '
      +'Select the whole flat-file tab, including its header rows, and copy that.';
    return out;
  }

  out.attrs=lines[hdr].map(function(c){ return String(c||'').trim(); });
  out.headerLines=lines.slice(0,hdr+1);
  out.templateType=(function(){
    var m=(raw[0]||'').match(/TemplateType=([^\t,;]+)/i);
    return m?m[1].trim():'';
  })();

  out.col.sku=out.attrs.indexOf(ATTR.sku);
  out.col.asin=out.attrs.indexOf(ATTR.asin);
  out.col.action=out.attrs.indexOf(ATTR.action);
  out.col.cond=out.attrs.indexOf(ATTR.cond);
  out.col.chan=out.attrs.indexOf(ATTR.chan);
  out.col.price=(function(){
    for(var i=0;i<out.attrs.length;i++) if(PRICE_RE.test(out.attrs[i])) return i;
    return -1;
  })();

  if(out.col.sku===-1 || out.col.asin===-1){
    out.problem='Found the header row but not both key columns (SKU and ASIN).';
    return out;
  }

  var get=function(cells,i){ return i>=0 ? String(cells[i]==null?'':cells[i]).trim() : ''; };
  var asinOk=function(v){ return /^[A-Z0-9]{10}$/i.test(v); };

  for(var r=hdr+1;r<lines.length;r++){
    var cells=lines[r];
    var joined=cells.join('').trim();
    if(!joined){ continue; }

    var sku=get(cells,out.col.sku), asin=get(cells,out.col.asin), price=get(cells,out.col.price);

    /* Amazon's template ships an example row directly under the field
       names. Flagged, not assumed: you decide whether it goes up. */
    var looksExample = (r===hdr+1) && (!asinOk(asin) || /example/i.test(cells.join(' ')));
    if(looksExample){
      out.exampleLine=cells;
      out.skipped.push({line:r+1, why:'Amazon\'s example row', text:joined.slice(0,60)});
      continue;
    }

    var row={ line:r+1, cells:cells, sku:sku, asin:asin, price:price,
              action:get(cells,out.col.action), cond:get(cells,out.col.cond),
              chan:get(cells,out.col.chan), problems:[] };

    if(!asin) row.problems.push('no ASIN');
    else if(!asinOk(asin)) row.problems.push('ASIN "'+asin+'" is not 10 characters');
    if(!sku) row.problems.push('no SKU');
    else if(sku.length>40) row.problems.push('SKU is longer than 40 characters');
    if(out.col.price===-1) row.problems.push('the paste has no price column');
    else if(!price) row.problems.push('no listing price');
    else if(!/^\d+(\.\d{1,2})?$/.test(price.replace(/^[£$€]/,''))) row.problems.push('price "'+price+'" is not a plain number');
    else if(parseFloat(price.replace(/^[£$€]/,''))<=0) row.problems.push('price is zero');
    if(out.col.action!==-1 && !row.action) row.problems.push('no record action');
    if(cells.length>out.attrs.length) row.problems.push('row has more columns than the header');

    out.rows.push(row);
  }

  /* batch-level clashes - these are the ones that cost a re-upload */
  var bySku={}, byAsin={};
  out.rows.forEach(function(row){
    if(row.sku){ (bySku[row.sku]=bySku[row.sku]||[]).push(row); }
    if(row.asin){ (byAsin[row.asin]=byAsin[row.asin]||[]).push(row); }
  });
  Object.keys(bySku).forEach(function(s){
    if(bySku[s].length>1){
      var asins={};
      bySku[s].forEach(function(r){ asins[r.asin]=1; });
      var msg=Object.keys(asins).length>1
        ? 'SKU '+s+' is used for more than one ASIN in this batch'
        : 'SKU '+s+' appears '+bySku[s].length+' times in this batch';
      bySku[s].forEach(function(r){ r.problems.push(msg); });
    }
  });
  Object.keys(byAsin).forEach(function(a){
    var skus={};
    byAsin[a].forEach(function(r){ if(r.sku) skus[r.sku]=1; });
    if(Object.keys(skus).length>1){
      byAsin[a].forEach(function(r){
        r.problems.push('ASIN '+a+' has two different SKUs here ('+Object.keys(skus).join(', ')+') — that creates a duplicate listing');
      });
    }
  });

  out.ok=true;
  return out;
}

/* ================= building the file ================= */
/* Header block verbatim, then only the rows that passed. Padded to the
   header width so a short row cannot shift a column. */
function buildFile(p, rows){
  var width=p.attrs.length;
  var pad=function(cells){
    var c=cells.slice(0,width);
    while(c.length<width) c.push('');
    return c.map(function(v){ return String(v==null?'':v).replace(/[\t\r\n]+/g,' '); }).join('\t');
  };
  var lines=p.headerLines.map(pad).concat(rows.map(function(r){ return pad(r.cells); }));
  return lines.join('\r\n')+'\r\n';
}
function stamp(){
  var d=new Date(), z=function(n){ return (n<10?'0':'')+n; };
  return ''+d.getFullYear()+z(d.getMonth()+1)+z(d.getDate())+'-'+z(d.getHours())+z(d.getMinutes());
}
function download(text, name){
  var blob=new Blob([text],{type:'text/tab-separated-values'});
  var url=URL.createObjectURL(blob);
  var a=document.createElement('a');
  a.href=url; a.download=name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function(){ URL.revokeObjectURL(url); }, 4000);
}

/* ================= finding Amazon's upload form ================= */
/* Discovered, never hardcoded: Amazon rearranges this page, and a stale
   selector that silently matches the wrong control is worse than none. */
function findForm(){
  var f={ input:null, inputs:[], submit:null, select:null, selectMatch:'', notes:[] };

  f.inputs=A(document.querySelectorAll('input[type="file"]'));
  if(!f.inputs.length){ f.notes.push('no file input on this page'); return f; }
  /* a visible one wins; otherwise the first (Amazon often hides it behind
     a styled button, which is normal) */
  f.input=f.inputs.filter(V)[0] || f.inputs[0];
  if(!V(f.input)) f.notes.push('the file input is hidden behind a styled button — normal, still usable');

  var scope=f.input.closest ? (f.input.closest('form') || f.input.closest('div[class*="upload" i]') || document) : document;
  var cands=A(scope.querySelectorAll('button,input[type="submit"],a[role="button"],span[role="button"]'));
  if(scope!==document) cands=cands.concat(A(document.querySelectorAll('button,input[type="submit"]')));
  f.submit=cands.filter(function(b){
    var t=(X(b)||b.value||'').trim();
    return /^(upload|upload file|upload now|submit|submit file)$/i.test(t) && V(b) && !b.disabled;
  })[0]||null;
  if(!f.submit) f.notes.push('no enabled Upload button found yet');

  var sels=A(scope.querySelectorAll('select')).filter(V);
  if(sels.length){
    f.select=sels[0];
    var want=/listing\s*loader|add\s*offer|offer\s*only|product\s*matching/i;
    var opt=A(f.select.options).filter(function(o){ return want.test(X(o)); })[0];
    f.selectMatch=opt?X(opt):'';
  }
  return f;
}

async function attach(text, name, alsoUpload){
  var f=findForm();
  if(!f.input){
    log('ABORT: no file input — are you on Add Products via Upload?');
    return {ok:false, why:'No file upload form on this page. Go to Inventory → Add Products via Upload, '
           +'open the "Check and Upload your Inventory File" section, then try again.'};
  }

  var file;
  try{
    file=new File([text], name, {type:'text/plain'});
  }catch(e){
    var b=new Blob([text],{type:'text/plain'});
    b.name=name; file=b;
  }
  try{
    var dt=new DataTransfer();
    dt.items.add(file);
    f.input.files=dt.files;
  }catch(e){
    log('ABORT: this browser would not let the file be attached: '+e.message);
    return {ok:false, why:'Chrome refused to attach the file. Use "Download the .txt" and pick it by hand.'};
  }
  f.input.dispatchEvent(new Event('input',{bubbles:true}));
  f.input.dispatchEvent(new Event('change',{bubbles:true}));
  log('attached '+name+' ('+text.length+' bytes) to the form');

  var attachedName=(f.input.files&&f.input.files[0]&&f.input.files[0].name)||'';
  if(attachedName!==name){
    log('WARNING: the form reports "'+attachedName+'" rather than our file');
    return {ok:false, why:'The file did not stick to the form. Use "Download the .txt" and pick it by hand.', form:f};
  }

  if(f.select && f.selectMatch){
    log('file type menu offers "'+f.selectMatch+'" — leaving it for you to confirm');
  }

  if(!alsoUpload) return {ok:true, attachedOnly:true, form:f};

  if(!f.submit){
    return {ok:false, attached:true, form:f,
            why:'File is attached, but no Upload button was found — press Amazon\'s Upload button yourself.'};
  }
  if(f.select && !f.selectMatch){
    return {ok:false, attached:true, form:f,
            why:'File is attached, but I could not tell which file type to choose. Pick the file type, then press Upload.'};
  }

  log('clicking "'+(X(f.submit)||f.submit.value)+'"');
  var before=location.href;
  try{ f.submit.click(); }catch(e){ log('submit click threw: '+e.message); }

  /* Wait for evidence. No evidence means no claim of success. */
  /* overridable so the test harness does not have to wait 40 real seconds */
  var seen=await evidence(before, window.__ilEvidenceMs||40000);
  log('after upload: '+seen.what);
  return {ok:!!seen.good, uploaded:true, evidence:seen, form:f};
}

/* Amazon's words only. Scanning the whole body would include this panel's
   own text, and the panel says things like "Monitor Upload Status" - which
   would be read back as evidence of our own success. */
function pageText(){
  var out=[];
  A(document.body?document.body.children:[]).forEach(function(n){
    if(n.id===PANEL_ID) return;
    out.push(n.innerText||n.textContent||'');
  });
  return out.join('\n');
}
function evidence(beforeUrl, ms){
  var t0=Date.now();
  return new Promise(function(res){
    (function p(){
      var body=pageText();
      if(/batch\s*id|upload\s*(was\s*)?(successful|submitted|received)|processing\s*report|your\s*file\s*(has\s*been\s*)?(uploaded|submitted)/i.test(body))
        return res({good:true, what:'Amazon acknowledged the upload on the page'});
      if(/monitor\s*upload\s*status/i.test(body) && location.href!==beforeUrl)
        return res({good:true, what:'moved to Monitor Upload Status'});
      if(/error|invalid|failed|not\s*supported/i.test(body) && Date.now()-t0>4000)
        return res({good:false, what:'the page is showing an error — read it before retrying'});
      if(location.href!==beforeUrl)
        return res({good:true, what:'the page navigated to '+location.href});
      if(Date.now()-t0>ms)
        return res({good:false, what:'nothing changed on the page within '+(ms/1000)+'s — treat it as not submitted and check Monitor Upload Status'});
      setTimeout(p,500);
    })();
  });
}

/* ================= panel ================= */
var state={ parsed:null, good:[], bad:[] };

function render(){
  var p=state.parsed;
  var box=document.getElementById('__il_review');
  if(!p){ box.style.display='none'; return; }
  box.style.display='block';

  if(!p.ok){
    box.innerHTML='<div style="color:#b12704;font-weight:600">'+esc(p.problem)+'</div>';
    setButtons(false);
    return;
  }
  state.good=p.rows.filter(function(r){ return !r.problems.length; });
  state.bad =p.rows.filter(function(r){ return r.problems.length; });

  var h='<div style="font-weight:700;margin-bottom:4px">'+p.rows.length+' row'+(p.rows.length===1?'':'s')+' found'
      +(p.templateType?' <span style="font-weight:400;color:#777;font-size:11px">('+esc(p.templateType)+')</span>':'')+'</div>'
    +'<div style="font-size:11px;color:#777;margin-bottom:7px">'+p.headerLines.length+' header rows kept exactly as pasted · '
    +p.attrs.length+' columns</div>';

  h+='<div style="max-height:190px;overflow:auto;border:1px solid #e6e6e6;border-radius:6px">'
    +'<table style="width:100%;border-collapse:collapse;font-size:11.5px">';
  state.good.concat(state.bad).forEach(function(r){
    var bad=r.problems.length;
    h+='<tr style="border-bottom:1px solid #f1f1f1;'+(bad?'background:#fdf3f1':'')+'">'
      +'<td style="padding:4px 6px;white-space:nowrap;font-family:Menlo,Consolas,monospace">'+esc(r.asin||'—')+'</td>'
      +'<td style="padding:4px 6px;white-space:nowrap;font-family:Menlo,Consolas,monospace;color:#555">'+esc(r.sku||'—')+'</td>'
      +'<td style="padding:4px 6px;text-align:right;white-space:nowrap">'+esc(r.price||'—')+'</td>'
      +'<td style="padding:4px 6px;color:'+(bad?'#b12704':'#1a7f37')+'">'
      +(bad?esc(r.problems.join('; ')):'ok')+'</td></tr>';
  });
  h+='</table></div>';

  if(p.skipped.length){
    h+='<div style="font-size:11px;color:#777;margin-top:6px">Skipped: '
      +p.skipped.map(function(s){ return 'line '+s.line+' ('+esc(s.why)+')'; }).join(', ')+'</div>';
  }
  if(state.bad.length){
    h+='<div style="margin-top:7px;padding:7px 9px;background:#fdecea;color:#b12704;border-radius:6px;font-size:12px;font-weight:600">'
      +state.bad.length+' row'+(state.bad.length===1?'':'s')+' will NOT be uploaded. Fix them in the sheet and paste again, '
      +'or upload the '+state.good.length+' that are fine.</div>';
  }
  box.innerHTML=h;
  setButtons(state.good.length>0);
}
function setButtons(on){
  ['__il_dl','__il_att','__il_go'].forEach(function(id){
    var b=document.getElementById(id);
    if(b){ b.disabled=!on; b.style.opacity=on?'1':'.5'; b.style.cursor=on?'pointer':'not-allowed'; }
  });
  var g=document.getElementById('__il_go');
  if(g) g.textContent = on ? 'Upload '+state.good.length+' offer'+(state.good.length===1?'':'s') : 'Upload';
}
function status(s,colour){
  var e=document.getElementById('__il_status');
  if(e){ e.textContent=s; e.style.color=colour||'#333'; }
}

function doParse(){
  var t=document.getElementById('__il_paste').value;
  state.parsed=parsePaste(t);
  log(state.parsed.ok ? 'parsed: '+state.parsed.rows.length+' data rows, '+state.parsed.headerLines.length+' header rows'
                      : 'paste rejected: '+state.parsed.problem);
  render();
  status('');
}

async function run(mode){
  if(!state.good.length) return;
  var p=state.parsed;
  var text=buildFile(p, state.good);
  var name='listing-loader-'+stamp()+'.txt';

  if(mode==='download'){
    download(text,name);
    log('downloaded '+name);
    status('Downloaded '+name+' — '+state.good.length+' offers. Upload it by hand to check Amazon accepts it.','#1a7f37');
    return;
  }

  if(mode==='upload' && !(await confirmBox(state.good.length))) return;

  status(mode==='attach'?'Attaching…':'Uploading…');
  var res=await attach(text,name, mode==='upload');
  if(res.ok && res.attachedOnly){
    status('Attached '+name+' ('+state.good.length+' offers). Check the file type, then press Amazon\'s Upload button.','#1a7f37');
  } else if(res.ok){
    status(state.good.length+' offers submitted — '+res.evidence.what+'. Check Monitor Upload Status for the processing report.','#1a7f37');
  } else {
    status(res.why || ('Not submitted — '+(res.evidence?res.evidence.what:'no confirmation from Amazon')),'#b12704');
  }
  showLogLink();
}

function confirmBox(n){
  return new Promise(function(res){
    var box=document.getElementById('__il_confirm');
    box.innerHTML='<div style="font-weight:700;color:#b12704;margin-bottom:6px">Create '+n+' live offer'+(n===1?'':'s')+'?</div>'
      +'<div style="font-size:12px;color:#555;margin-bottom:9px">This submits the file to Seller Central. '
      +'Offers go live against existing ASINs at the prices shown above.</div>'
      +'<div style="display:flex;gap:8px">'
      +'<button id="__il_no" style="flex:1;padding:9px;border:1px solid #888;background:#fff;border-radius:6px;cursor:pointer;font-weight:600">Back</button>'
      +'<button id="__il_yes" style="flex:2;padding:9px;border:0;background:#b12704;color:#fff;border-radius:6px;cursor:pointer;font-weight:700">Yes, upload '+n+'</button></div>';
    box.style.display='block';
    document.getElementById('__il_no').onclick=function(){ box.style.display='none'; res(false); };
    document.getElementById('__il_yes').onclick=function(){ box.style.display='none'; res(true); };
  });
}
function showLogLink(){
  var l=document.getElementById('__il_logwrap');
  if(l) l.style.display='block';
}

function openPanel(){
  if(document.getElementById(PANEL_ID)) return document.getElementById(PANEL_ID);
  var P=document.createElement('div');
  P.id=PANEL_ID;
  P.style.cssText='position:fixed;right:16px;bottom:16px;z-index:2147483647;background:#fff;color:#111;'
    +'border:2px solid #232f3e;border-radius:12px;padding:15px 16px;width:460px;max-height:88vh;overflow:auto;'
    +'box-shadow:0 10px 36px rgba(0,0,0,.3);font:13px/1.5 Arial,Helvetica,sans-serif';
  P.innerHTML=
    '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:9px">'
    +'<strong style="font-size:15px">Add to Inventory <span style="font-weight:400;color:#888;font-size:12px">'+VER+'</span></strong>'
    +'<button id="__il_x" style="background:none;border:0;font-size:22px;line-height:1;cursor:pointer;color:#666">&times;</button></div>'
    +'<div style="font-size:12px;color:#555;margin-bottom:9px">In the master sheet, open the flat-file tab, select everything '
    +'(Ctrl+A) and copy. Paste it below — header rows and all.</div>'
    +'<textarea id="__il_paste" placeholder="Paste the flat-file tab here" style="width:100%;height:76px;'
    +'box-sizing:border-box;padding:8px;border:1px solid #bbb;border-radius:6px;font:11px/1.4 Menlo,Consolas,monospace;resize:vertical"></textarea>'
    +'<div style="display:flex;gap:6px;margin:7px 0 9px">'
    +'<button id="__il_check" style="flex:1;padding:8px;border:1px solid #232f3e;background:#fff;border-radius:6px;cursor:pointer;font-weight:700">Check the rows</button>'
    +'<button id="__il_clear" style="padding:8px 11px;border:1px solid #bbb;background:#fff;border-radius:6px;cursor:pointer">Clear</button></div>'
    +'<div id="__il_review" style="display:none;margin-bottom:10px"></div>'
    +'<div style="display:flex;gap:6px">'
    +'<button id="__il_dl" disabled style="flex:1;padding:9px;font-size:12px;border:1px solid #888;background:#fff;border-radius:6px;font-weight:600">Download the .txt</button>'
    +'<button id="__il_att" disabled style="flex:1;padding:9px;font-size:12px;border:1px solid #232f3e;background:#fff;border-radius:6px;font-weight:600">Attach only</button>'
    +'<button id="__il_go" disabled style="flex:1;padding:9px;font-size:12px;border:0;background:#b12704;color:#fff;border-radius:6px;font-weight:700">Upload</button></div>'
    +'<div id="__il_confirm" style="display:none;margin-top:11px;padding-top:11px;border-top:2px solid #b12704"></div>'
    +'<div id="__il_status" style="margin-top:8px;font-size:12px"></div>'
    +'<div id="__il_logwrap" style="display:none;margin-top:8px">'
    +'<a href="#" id="__il_logt" style="font-size:11px;color:#0066c0">show log</a>'
    +'<pre id="__il_log" style="display:none;margin:5px 0 0;padding:7px;background:#111;color:#9f9;'
    +'font:10px/1.35 Menlo,Consolas,monospace;border-radius:6px;max-height:150px;overflow:auto;white-space:pre-wrap"></pre></div>';
  document.body.appendChild(P);

  document.getElementById('__il_x').onclick=function(){ P.remove(); };
  document.getElementById('__il_check').onclick=doParse;
  document.getElementById('__il_clear').onclick=function(){
    document.getElementById('__il_paste').value='';
    state.parsed=null; render(); status('');
  };
  document.getElementById('__il_paste').addEventListener('paste', function(){ setTimeout(doParse, 60); });
  document.getElementById('__il_dl').onclick=function(){ run('download'); };
  document.getElementById('__il_att').onclick=function(){ run('attach'); };
  document.getElementById('__il_go').onclick=function(){ run('upload'); };
  document.getElementById('__il_logt').onclick=function(e){
    e.preventDefault();
    var pre=document.getElementById('__il_log');
    pre.style.display = pre.style.display==='none' ? 'block' : 'none';
    this.textContent = pre.style.display==='none' ? 'show log' : 'hide log';
    pre.textContent=LOG.slice(-40).join('\n');
  };

  /* Say up front whether this page can actually take a file. */
  var f=findForm();
  if(!f.input){
    status('No upload form on this page. Go to Inventory → Add Products via Upload, open '
      +'"Check and Upload your Inventory File", then reopen this. You can still check rows and download the .txt.','#b12704');
  } else {
    log('upload form found'+(f.submit?' with an Upload button':' (no Upload button yet)'));
  }
  setButtons(false);
  return P;
}

window.__ilOpen=function(){ openPanel(); };
window.__ilTest={ parsePaste:parsePaste, buildFile:buildFile, findForm:findForm, attach:attach,
                  state:state, log:function(){ return LOG; } };
})();
