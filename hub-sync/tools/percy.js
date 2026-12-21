(function(){
'use strict';
var ORIGIN = location.origin;
if(!/amazon\./.test(location.hostname)){ alert('Run this on your Amazon orders page.'); return; }
var existing = document.getElementById('__percy_panel');
if(existing){ existing.remove(); return; }

/* ---------- pacing ----------
   Completeness beats speed. Pages are considered ready only when the
   element count has stopped changing, not when the first one appears. */
var POLL_MS      = 400;   // how often we look at a loading frame
var SETTLE_POLLS = 4;     // consecutive unchanged polls before we read it
var LIST_TIMEOUT = 60000; // first list page: it may be a cold load
var PAGE_PROBE   = 15000; // later list pages: past the end we must not sit here
var CLICK_PROBE  = 8000;  // pagination click that changes nothing = last page
var DET_TIMEOUT  = 45000;
var LANES        = 2;     // concurrent order-detail frames (was 4)
var LANE_GAP_MS  = 350;   // breather between detail fetches
var DET_RETRIES  = 2;     // retries for a detail page that came back empty
var PAGE_RETRIES = 3;     // retries for a list page that genuinely failed

/* ---------- helpers ---------- */
function txt(el){ return el ? (el.textContent||'').replace(/\s+/g,' ').trim() : ''; }
function money(s){ var m=String(s||'').match(/£\s*([\d,]+(?:\.\d{1,2})?)/); return m?parseFloat(m[1].replace(/,/g,'')):null; }
function asinOf(href){ return (String(href||'').match(/\/(?:dp|product|gp\/product)\/([A-Z0-9]{10})/)||[])[1]||null; }
function esc(s){ return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];}); }
function htmlToText(h){ var d=document.createElement('div'); d.innerHTML=h; return txt(d); }
function num(s){ var m=String(s||'').replace(/[^\d]/g,''); return m?parseInt(m,10):null; }
function wait(ms){ return new Promise(function(r){ setTimeout(r,ms); }); }
function arr(nl){ return Array.prototype.slice.call(nl||[]); }
var PROD_SEL = 'a[href*="/dp/"], a[href*="/product/"]';

/* Distinct ASINs reachable under a node. Used to decide how far an
   item's own scope extends before it starts overlapping its neighbour. */
function asinsUnder(node){
  var out = {};
  arr(node.querySelectorAll(PROD_SEL)).forEach(function(a){
    var s = asinOf(a.getAttribute('href'));
    if(s) out[s] = 1;
  });
  return Object.keys(out);
}

/* Widest ancestor of `a` that still contains only this one product.
   Lets us read a per-item quantity badge without pairing by index. */
function itemScope(a, stopAt){
  var best = a, p = a.parentElement, hops = 0;
  while(p && p !== stopAt && hops < 8){
    if(asinsUnder(p).length > 1) break;
    best = p; p = p.parentElement; hops++;
  }
  return best;
}
function qtyIn(scope){
  if(!scope) return null;
  var q = scope.querySelector('.product-image__qty, .itemQuantity');
  var n = q ? num(txt(q)) : null;
  if(n && n > 0) return n;
  var m = txt(scope).match(/\bQty:?\s*(\d{1,4})\b/i);
  return m ? parseInt(m[1],10) : null;
}

var PRESETS = {
  addproduct:{label:'Seller Central → Add a Product search', url:'https://sellercentral.amazon.co.uk/product-search/search?q={ASIN}'},
  sellyours:{label:'Seller Central → Sell yours (list on this ASIN)', url:'https://sellercentral.amazon.co.uk/abis/listing/syh?asin={ASIN}&marketplaceID=A1F83G8C2ARO7P'},
  catalog:{label:'Seller Central → Catalogue item detail', url:'https://sellercentral.amazon.co.uk/skucentral?mSku={ASIN}&ref=xx_myisku_dnav_xx'},
  retail:{label:'Amazon product page', url:'https://www.amazon.co.uk/dp/{ASIN}'}
};
var TPL = PRESETS.addproduct.url;
var PLAIN = false;
var HEADERS = ['Deliver To','Address Line 1','Delivery Address','Arriving','Order Date','Order #','ASIN','Add To Inventory','Item Name','Quantity','Unit Price','Order Total','Line Total','COG (inc VAT)','Sold By','Items In Order','Flags','SellerAmp'];

/* ---------- panel ---------- */
var P = document.createElement('div');
P.id='__percy_panel';
P.style.cssText='position:fixed;top:20px;right:20px;z-index:2147483647;background:#fff;color:#111;border:1px solid #ccc;border-radius:12px;padding:18px;width:720px;max-height:90vh;overflow:auto;box-shadow:0 8px 32px rgba(0,0,0,.22);font:13px/1.5 Arial,Helvetica,sans-serif';
document.body.appendChild(P);

function shell(inner){
  P.innerHTML='<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px"><strong style="font-size:15px">Percy Prep Extractor <span style="font-weight:400;color:#888">v9.2</span></strong><button id="__percy_x" style="background:none;border:0;font-size:22px;line-height:1;cursor:pointer;color:#666">&times;</button></div>'+inner;
  P.querySelector('#__percy_x').onclick=function(){ P.remove(); };
}
function status(msg){ shell('<div style="padding:18px 4px;font-size:13px">'+esc(msg)+'</div>'); }

/* ---------- hidden frame loader ----------
   Waits for the page to STOP changing, not for its first element. */
function frame(url, readySel, timeout, settleSel, emptyTest){
  timeout  = timeout || 45000;
  settleSel = settleSel || readySel;
  return new Promise(function(resolve){
    var f=document.createElement('iframe');
    f.style.cssText='position:fixed;left:-99999px;top:0;width:1280px;height:2400px;opacity:0;border:0';
    f.setAttribute('aria-hidden','true');
    var done=false, t0=Date.now(), last=-1, stable=0, emptyRuns=0;
    function finish(reason){ if(done) return; done=true; f.__settle=reason; resolve(f); }
    function check(){
      if(done) return;
      var d=null;
      try{ d=f.contentDocument; }catch(e){ return finish('cross-origin'); }
      if(d && d.querySelector(readySel)){
        var n=d.querySelectorAll(settleSel).length;
        if(n>0 && n===last){ stable++; } else { stable=0; last=n; }
        if(stable>=SETTLE_POLLS) return finish('settled');
      }else if(emptyTest){
        /* The page rendered fine and simply has nothing on it - that is an
           answer, not a failure. Without this we sat out the whole timeout
           on the page past the end of the list, several times over.
           Deliberately slow to conclude: calling a still-loading page empty
           would truncate the run, which is the failure we care most about. */
        if(emptyTest(d, Date.now()-t0)){ emptyRuns++; if(emptyRuns>=3) return finish('empty'); }
        else emptyRuns=0;
      }
      if(Date.now()-t0>timeout) return finish('timeout');
      setTimeout(check, POLL_MS);
    }
    f.onload=check;
    document.body.appendChild(f);
    f.src=url;
    setTimeout(check, 500);
  });
}

/* True when an orders page has finished loading and holds no order cards.
   Two tiers, both time-gated, so a slow render is never mistaken for an
   empty page: an explicit "no orders" message is trusted after 3s, a bare
   orders shell with nothing in it only after 9s. */
function listEmpty(d, elapsed){
  if(!d || d.readyState!=='complete' || !d.body) return false;
  if(d.querySelector('.js-order-card, .order-card, input[name="aggregatedFields"], [id="orderCard"]')) return false;
  var t=d.body.innerText||'';
  if(t.length<40) return false;
  if(/no orders|didn'?t find any orders|no undispatched/i.test(t)) return elapsed>3000;
  if(/your orders/i.test(t)) return elapsed>9000;
  return false;
}

var READY = '.js-order-card, .order-card, input[name="aggregatedFields"]';
var LIST_SETTLE = '.js-order-card, .order-card, [id="orderCard"], ' + PROD_SEL;
var DET_READY = '[data-component="purchasedItems"],[data-component="cancelledOrderBanner"],[data-component="chargeSummary"]';
var DET_SETTLE = '[data-component="purchasedItemsRightGrid"], [data-component="purchasedItems"] ' + PROD_SEL;

/* A card we could not parse still becomes a visible, flagged order with
   whatever we can salvage. One bad card must never end a run. */
function badCard(card, page, idx, err){
  var raw='';
  try{ raw=(card.innerText||''); }catch(e){}
  var asins={};
  try{ asinsUnder(card).forEach(function(s){ asins[s]=1; }); }catch(e){}
  return {
    page:page, idx:idx,
    orderId:(raw.match(/(\d{3}-\d{7}-\d{7})/)||[])[1]||null,
    orderDate:null, orderTotal:money(raw), status:'', deliverTo:null,
    address1:null, addressFull:null,
    items:Object.keys(asins).map(function(a){
      return {asin:a, title:null, qty:1, unitPrice:null, problems:['card-parse-error']};
    }),
    problems:['card-parse-error:'+String((err&&err.message)||err).slice(0,60)]
  };
}

/* ---------- classic order card (.js-order-card) ---------- */
function readClassicCard(card, page, idx){
  var hdr=txt(card.querySelector('.order-header'))||txt(card);
  var o={
    page:page, idx:idx,
    orderId:(hdr.match(/ORDER\s*#\s*(\d{3}-\d{7}-\d{7})/i)||[])[1]||null,
    orderDate:(hdr.match(/ORDER PLACED\s+(\d{1,2}\s+\w+\s+\d{4})/i)||[])[1]||null,
    orderTotal:money((hdr.match(/TOTAL\s*(£[\d,]+(?:\.\d{1,2})?)/i)||[])[1]),
    status:txt(card.querySelector('.yohtmlc-shipment-status-primaryText'))||txt(card.querySelector('.yohtmlc-shipment-status-secondaryText'))||'',
    deliverTo:(hdr.match(/DISPATCH TO\s+(.+?)\s+ORDER\s*#/i)||[])[1]||null,
    address1:null, addressFull:null, items:[], problems:[]
  };
  if(!o.orderId){
    var link=card.querySelector('a[href*="orderID="]');
    o.orderId=(String(link&&link.getAttribute('href')).match(/orderID=([\w-]+)/)||[])[1]||null;
  }
  var seen={}, list=[];
  arr(card.querySelectorAll(PROD_SEL)).forEach(function(a){
    var asin=asinOf(a.getAttribute('href'));
    if(!asin) return;
    var t=txt(a);
    if(seen[asin]){
      if(t.length>String(seen[asin].title||'').length) seen[asin].title=t;
      seen[asin].anchors++;
      return;
    }
    var scope=itemScope(a, card);
    seen[asin]={asin:asin,title:t,qty:qtyIn(scope),unitPrice:null,anchors:1,problems:[]};
    list.push(seen[asin]);
  });
  list.forEach(function(it){
    if(it.qty==null){ it.qty=1; it.problems.push('qty-assumed-1'); }
    if(!it.title){ it.title=null; it.problems.push('no-title'); }
  });
  o.items=list;
  if(/cancel/i.test(o.status)) o.cancelled=true;
  if(!o.orderId) o.problems.push('no-order-id');
  if(!o.items.length) o.problems.push('no-items-on-card');
  return o;
}

/* ---------- new React order card ---------- */
function readModernCard(card, page, idx){
  var agg={};
  var inp=card.querySelector('input[name="aggregatedFields"]');
  if(inp){ try{ agg=JSON.parse(inp.value)||{}; }catch(e){} }
  var hdr=txt(card.querySelector('[id="orderCardHeader"]')||card);
  var o={
    page:page, idx:idx,
    orderId: agg.orderId || (hdr.match(/Order\s*#\s*(\d{3}-\d{7}-\d{7})/i)||[])[1] || null,
    orderDate: (hdr.match(/Order placed\s+(\d{1,2}\s+\w+\s+\d{4})/i)||[])[1] || null,
    orderTotal: money((hdr.match(/Total\s*(£[\d,]+(?:\.\d{1,2})?)/i)||[])[1]),
    deliverTo: agg.shipToFullName || (hdr.match(/(?:Dispatch|Deliver) to\s+(.+?)\s+(?:Placed by|Order\s*#)/i)||[])[1] || null,
    address1:null, addressFull:null, status:'', items:[], problems:[]
  };
  if(!o.orderId){
    var link=card.querySelector('a[href*="orderID="]');
    o.orderId=(String(link&&link.getAttribute('href')).match(/orderID=([\w-]+)/)||[])[1]||null;
  }
  if(agg.shipToDisplayableAddress){
    var parts=String(agg.shipToDisplayableAddress).split(/<br\s*\/?>/i).map(htmlToText).filter(Boolean);
    o.address1=parts[0]||null;
    o.addressFull=parts.join(', ')||null;
  }
  var boxes=card.querySelectorAll('[id="orderCardDeliveryBox"]');
  if(!boxes.length) boxes=[card];
  var statuses=[], seen={}, list=[];
  arr(boxes).forEach(function(box){
    var s=txt(box.querySelector('.a-row.a-size-medium .a-text-bold')) || txt(box.querySelector('.a-text-bold'));
    if(s && statuses.indexOf(s)===-1) statuses.push(s);
    /* Every product anchor in the box, not just rows that happen to carry
       an itemDetail id - a missing id used to drop the whole item. */
    arr(box.querySelectorAll(PROD_SEL)).forEach(function(a){
      var asin=asinOf(a.getAttribute('href'));
      if(!asin) return;
      var t=txt(a);
      if(/^\d{1,4}$/.test(t)) t='';
      if(seen[asin]){
        /* Titles are kept as strings here and only nulled at the end.
           Storing null up front made this comparison throw on the second
           anchor for an ASIN, which killed the whole run. */
        if(t.length>String(seen[asin].title||'').length) seen[asin].title=t;
        return;
      }
      var scope=itemScope(a, box);
      seen[asin]={
        asin:asin, title:t,
        qty:qtyIn(scope),
        unitPrice:money(txt(scope.querySelector('.a-price .a-offscreen'))||txt(scope.querySelector('.a-price'))||txt(scope.querySelector('.a-color-price'))),
        soldBy:null, problems:[]
      };
      list.push(seen[asin]);
    });
  });
  list.forEach(function(it){
    if(it.qty==null){ it.qty=1; it.problems.push('qty-assumed-1'); }
    if(!it.title){ it.title=null; it.problems.push('no-title'); }
  });
  o.items=list;
  o.status=statuses.join(' / ');
  if(/cancel/i.test(o.status)) o.cancelled=true;
  if(!o.orderId) o.problems.push('no-order-id');
  if(!o.items.length) o.problems.push('no-items-on-card');
  return o;
}

function modernCards(d){
  var out=[], seen=[];
  function add(c){ if(c && seen.indexOf(c)===-1){ seen.push(c); out.push(c); } }
  arr(d.querySelectorAll('input[name="aggregatedFields"]')).forEach(function(i){
    add((i.closest?i.closest('[id="orderCard"]'):null)||i.parentElement);
  });
  arr(d.querySelectorAll('[id="orderCard"]')).forEach(function(c){
    var h=c.querySelector('[id="orderCardHeader"]');
    if(h && /\d{3}-\d{7}-\d{7}/.test(h.textContent||'')) add(c);
  });
  return out;
}
function headlineCount(d){
  var t=(d.body.innerText||'');
  var m=t.match(/(\d+)\s+undispatched orders/i) || t.match(/(\d+)\s+orders?\b/i);
  return m?parseInt(m[1],10):null;
}

/* ---------- classic: page through with &page=N ---------- */
function scanClassic(firstFrame, onProgress, audit){
  var all=[], seen={}, headline=headlineCount(firstFrame.contentDocument);
  function harvest(d,page){
    var cards=d.querySelectorAll('.js-order-card, .order-card');
    var added=0;
    arr(cards).forEach(function(c,i){
      var o;
      try{ o=readClassicCard(c,page,i); }
      catch(err){ o=badCard(c,page,i,err); audit.cardErrors.push('page '+page+' card '+(i+1)); }
      var key=o.orderId||('p'+page+'i'+i);
      if(!seen[key]){ seen[key]=1; all.push(o); added++; }
    });
    return {count:cards.length, added:added};
  }
  var r0=harvest(firstFrame.contentDocument,0);
  if(firstFrame.__settle==='timeout') audit.pageTimeouts.push(0);
  try{ firstFrame.remove(); }catch(e){}
  onProgress(1, all.length);

  function step(page, attempt){
    return frame(ORIGIN+'/your-orders/orders?orderFilter=open&page='+page, READY, PAGE_PROBE, LIST_SETTLE, listEmpty).then(function(f){
      var d=f.contentDocument, res={count:0,added:0}, settle=f.__settle;
      try{ res=harvest(d,page); }catch(e){}
      try{ f.remove(); }catch(e){}
      if(settle==='timeout') audit.pageTimeouts.push(page);
      onProgress(page+1, all.length);
      if(res.count===0){
        /* Page loaded and had no orders: that is the end of the list. */
        if(settle==='empty') return;
        if(attempt < PAGE_RETRIES){
          audit.pageRetries.push(page);
          return wait(1200*(attempt+1)).then(function(){ return step(page, attempt+1); });
        }
        audit.pagesGaveUp.push(page);
        return;
      }
      if((res.count<10 && res.added===0) || page>=60) return;
      return step(page+1, 0);
    });
  }
  var go = (r0.count===0) ? Promise.resolve() : step(1,0);
  return go.then(function(){ return {orders:all, headline:headline}; });
}

/* ---------- modern: click through client-side pagination ---------- */
function scanModern(f, onProgress, audit){
  var all=[], seen={}, page=0, headline=null;
  function doc(){ return f.contentDocument; }
  function sig(){
    try{ return arr(doc().querySelectorAll('input[name="aggregatedFields"]')).map(function(e){return String(e.value).slice(0,60);}).join('|'); }catch(e){ return ''; }
  }
  function grab(){
    var d=doc(); if(!d) return;
    if(headline==null) headline=headlineCount(d);
    modernCards(d).forEach(function(c,i){
      var o;
      try{ o=readModernCard(c,page,i); }
      catch(err){ o=badCard(c,page,i,err); audit.cardErrors.push('page '+(page+1)+' card '+(i+1)); }
      var key=o.orderId||('p'+page+'i'+i);
      if(!seen[key]){ seen[key]=1; all.push(o); }
    });
  }
  function settleAfterClick(before){
    return new Promise(function(res){
      var t0=Date.now(), last=-1, stable=0, moved=false;
      (function poll(){
        var d=doc();
        var now=sig();
        if(now && now!==before){
          moved=true;
          var n = d ? d.querySelectorAll(LIST_SETTLE).length : 0;
          if(n>0 && n===last){ stable++; } else { stable=0; last=n; }
          if(stable>=SETTLE_POLLS) return res(true);
        }
        /* Nothing changed at all within the probe window: the click did not
           paginate, so this was the last page. Don't sit out the full timeout. */
        if(!moved && Date.now()-t0>CLICK_PROBE) return res(false);
        if(Date.now()-t0>LIST_TIMEOUT){ audit.pageTimeouts.push(page+1); return res(moved); }
        setTimeout(poll, POLL_MS);
      })();
    });
  }
  function goNext(){
    var d=doc();
    var last=d&&d.querySelector('.a-pagination li.a-last, .a-pagination li:last-child');
    if(!last||/a-disabled/.test(last.className||'')) return Promise.resolve(false);
    var a=last.querySelector('a');
    if(!a) return Promise.resolve(false);
    var before=sig();
    a.click();
    return settleAfterClick(before);
  }
  function loop(){
    grab();
    onProgress(page+1, all.length);
    if(page>=79) return Promise.resolve();
    return goNext().then(function(ok){ if(!ok) return; page++; return loop(); });
  }
  return loop().then(function(){ try{f.remove();}catch(e){} return {orders:all, headline:headline}; });
}

function scanList(onProgress, audit){
  return frame(ORIGIN+'/your-orders/orders?orderFilter=open&page=0', READY, LIST_TIMEOUT, LIST_SETTLE).then(function(f){
    var d=f.contentDocument;
    if(d && d.querySelector('.js-order-card, .order-card')) return scanClassic(f,onProgress,audit);
    return scanModern(f,onProgress,audit);
  });
}

/* ---------- order details page ---------- */
function detailItems(d){
  var blocks = arr(d.querySelectorAll('[data-component="purchasedItems"]'));
  if(!blocks.length) blocks = [d.body];
  var items = [], covered = [];

  blocks.forEach(function(block){
    /* Primary pass: the right-hand grid is one per item. Quantity comes
       from the left grid that sits in the SAME row, found by walking up
       from the cell - never by index across the document. */
    arr(block.querySelectorAll('[data-component="purchasedItemsRightGrid"]')).forEach(function(cell){
      var titleEl = cell.querySelector('[data-component="itemTitle"]');
      var a = (titleEl && titleEl.querySelector('a[href]')) || cell.querySelector(PROD_SEL);
      var left = null, p = cell.parentElement, hops = 0;
      while(p && hops < 4 && !left){ left = p.querySelector('[data-component="purchasedItemsLeftGrid"]'); p = p.parentElement; hops++; }
      if(!a && left) a = left.querySelector(PROD_SEL);
      var qtyTxt = left ? txt(left) : '';
      var it = {
        asin: asinOf(a && a.getAttribute('href')),
        title: txt(titleEl) || txt(a) || null,
        qty: parseInt((qtyTxt.match(/^(\d{1,4})\b/)||[])[1] || '1', 10),
        unitPrice: money(txt(cell.querySelector('[data-component="unitPrice"]'))),
        soldBy: txt(cell.querySelector('[data-component="orderedMerchant"]')).replace(/^Sold by:\s*/i,'') || null,
        problems: []
      };
      if(!it.asin) it.problems.push('no-asin');
      if(it.unitPrice==null) it.problems.push('no-unit-price');
      items.push(it);
      covered.push(cell);
      if(left) covered.push(left);
    });

    /* Recovery sweep: any product anchor in this block that the grid pass
       did not cover becomes its own item rather than disappearing. */
    arr(block.querySelectorAll(PROD_SEL)).forEach(function(a){
      var asin = asinOf(a.getAttribute('href'));
      if(!asin) return;
      var isCovered = covered.some(function(n){ return n.contains(a); });
      if(isCovered) return;
      if(items.some(function(i){ return i.asin===asin; })) return;
      var scope = itemScope(a, block);
      items.push({
        asin: asin,
        title: txt(a) || null,
        qty: qtyIn(scope) || 1,
        unitPrice: money(txt(scope.querySelector('.a-price .a-offscreen'))||txt(scope.querySelector('.a-price'))),
        soldBy: null,
        problems: ['recovered-by-sweep']
      });
    });
  });
  return items;
}

function readDetails(orderId){
  return frame(ORIGIN+'/gp/your-account/order-details?orderID='+encodeURIComponent(orderId), DET_READY, DET_TIMEOUT, DET_SETTLE).then(function(f){
    var out={orderId:orderId, items:[], orderDate:null, shipStatus:null, charge:{}, problems:[]};
    if(f.__settle==='timeout') out.problems.push('details-slow-timeout');
    try{
      var d=f.contentDocument;
      if(d&&d.querySelector('[data-component="cancelledOrderBanner"]')){ out.cancelled=true; out.problems.push('order-cancelled'); }
      if(d&&d.querySelector('[data-component="purchasedItems"]')){
        out.orderDate=txt(d.querySelector('[data-component="orderDate"]'))||null;
        out.shipStatus=txt(d.querySelector('[data-component="shipmentStatus"]'))||null;

        var addr=d.querySelector('[data-component="shippingAddress"]');
        if(addr){
          var lis=addr.querySelectorAll('li');
          if(lis.length){
            out.deliverTo=txt(lis[0])||null;
            var bits=lis[1]?String(lis[1].innerHTML||'').split(/<br\s*\/?>/i).map(htmlToText).filter(Boolean):[];
            out.address1=bits.length?bits[0]:null;
            out.addressFull=bits.length?bits.join(', '):(txt(lis[1])||null);
          }else{
            out.addressFull=txt(addr).replace(/^(?:Dispatch|Deliver) to\s*/i,'')||null;
          }
        }

        var c=txt(d.querySelector('[data-component="chargeSummary"]'));
        var cNoBefore=c.replace(/Total before VAT:\s*£[\d,.]+/ig,'');
        out.charge={
          subtotal: money((c.match(/Subtotal:\s*(£[\d,.]+)/i)||[])[1]),
          postage: money((c.match(/(?:Postage|Delivery|Shipping)[^:]*:\s*(£[\d,.]+)/i)||[])[1]),
          beforeVat: money((c.match(/Total before VAT:\s*(£[\d,.]+)/i)||[])[1]),
          vat: money((c.match(/Estimated VAT:\s*(£[\d,.]+)/i)||cNoBefore.match(/VAT:\s*(£[\d,.]+)/i)||[])[1]),
          promo: money((c.match(/Promotion Applied:\s*-?(£[\d,.]+)/i)||[])[1]),
          grandTotal: money((c.match(/Grand Total:\s*(£[\d,.]+)/i)||[])[1])
        };

        out.items = detailItems(d);
        if(!out.items.length) out.problems.push('no-items-on-details');
      }else if(out.problems.indexOf('order-cancelled')===-1){
        out.problems.push('details-not-loaded');
      }
    }catch(e){ out.problems.push('details-error'); }
    try{ f.remove(); }catch(e){}
    return out;
  });
}

/* Retry a details page that came back empty before trusting the result. */
function readDetailsSure(orderId, attempt){
  attempt = attempt || 0;
  return readDetails(orderId).then(function(d){
    var empty = !d.cancelled && !d.items.length;
    if(empty && attempt < DET_RETRIES){
      return wait(1200*(attempt+1)).then(function(){ return readDetailsSure(orderId, attempt+1); });
    }
    if(empty) d.problems.push('details-failed-after-'+(DET_RETRIES+1)+'-tries');
    else if(attempt>0) d.problems.push('details-needed-retry');
    return d;
  });
}

function pool(tasks, size, onTick){
  var results=new Array(tasks.length), next=0, done=0;
  var lanes=Math.min(size,tasks.length)||1;
  function run(){
    if(next>=tasks.length) return Promise.resolve();
    var i=next++;
    return tasks[i]()
      .catch(function(e){ return {__failed:true, error:String(e&&e.message||e)}; })
      .then(function(r){
        results[i]=r; done++; if(onTick) onTick(done,tasks.length);
        return wait(LANE_GAP_MS).then(run);
      });
  }
  var starters=[];
  for(var k=0;k<lanes;k++) starters.push(run());
  return Promise.all(starters).then(function(){ return results; });
}

/* ---------- rows ----------
   The list card and the details page are two independent readings of the
   same order. Neither is allowed to silently shrink the other: we take the
   union and flag any disagreement. */
function reconcileItems(o, det){
  var listItems = o.items || [];
  var detItems  = (det && det.items) || [];
  var note = [];

  if(!detItems.length){
    return {
      items: listItems.map(function(i){
        return {asin:i.asin,title:i.title,qty:i.qty||1,unitPrice:i.unitPrice,soldBy:null,
                problems:['list-only'].concat(i.problems||[])};
      }),
      note: note
    };
  }

  var items = detItems.slice();
  var have = {};
  detItems.forEach(function(i){ if(i.asin) have[i.asin]=1; });

  listItems.forEach(function(i){
    if(!i.asin || have[i.asin]) return;
    items.push({asin:i.asin, title:i.title, qty:i.qty||1, unitPrice:i.unitPrice, soldBy:null,
                problems:['RECOVERED-from-list-missing-in-details'].concat(i.problems||[])});
    note.push('details missed '+i.asin);
  });

  var listAsins = {};
  listItems.forEach(function(i){ if(i.asin) listAsins[i.asin]=1; });
  detItems.forEach(function(i){
    if(i.asin && !listAsins[i.asin]) note.push('list missed '+i.asin);
  });

  return {items: items, note: note};
}

function buildRows(orders, details, dropped, audit){
  var rows=[];
  orders.forEach(function(o){
    var det=details[o.orderId];
    if(o.cancelled || (det&&det.cancelled)){ if(dropped) dropped.push(o.orderId); return; }

    var rec = reconcileItems(o, det);
    var items = rec.items;
    if(rec.note.length) audit.mismatches.push({orderId:o.orderId, note:rec.note.join('; ')});

    var arriving=o.status||(det&&det.shipStatus)||'';
    var noEta=arriving?'':'no-arrival-estimate';
    if(!arriving) arriving='No estimate shown';
    var deliverTo=o.deliverTo||(det&&det.deliverTo)||null;
    var addr1=o.address1||(det&&det.address1)||null;
    var addrFull=o.addressFull||(det&&det.addressFull)||null;
    var orderTotal=(det&&det.charge&&det.charge.grandTotal!=null)?det.charge.grandTotal:o.orderTotal;

    if(!items.length){
      audit.unparsed.push(o.orderId);
      rows.push({deliverTo:deliverTo,address1:addr1,addressFull:addrFull,arriving:arriving,orderId:o.orderId,
        orderDate:o.orderDate||(det&&det.orderDate),asin:'N/A',title:'(could not read items)',qty:null,unitPrice:null,
        orderTotal:orderTotal,lineTotal:orderTotal,cog:null,soldBy:null,itemsInOrder:0,
        flags:'UNPARSED'+(noEta?'|'+noEta:'')});
      return;
    }
    var gross=items.reduce(function(a,i){ return a+(i.unitPrice||0)*(i.qty||1); },0);
    items.forEach(function(i){
      var share=gross>0?((i.unitPrice||0)*(i.qty||1))/gross:1/items.length;
      var lineTotal=(orderTotal!=null)?Math.round(orderTotal*share*100)/100:null;
      rows.push({
        deliverTo:deliverTo, address1:addr1, addressFull:addrFull, arriving:arriving,
        orderId:o.orderId, orderDate:o.orderDate||(det&&det.orderDate),
        asin:i.asin||'N/A', title:i.title, qty:i.qty||null, unitPrice:i.unitPrice,
        orderTotal:orderTotal, lineTotal:lineTotal,
        cog:(lineTotal!=null&&i.qty)?Math.round(lineTotal/i.qty*100)/100:null,
        soldBy:i.soldBy, itemsInOrder:items.length,
        flags:[].concat(i.problems||[], noEta||[], (det&&det.problems)||[], o.problems||[]).filter(Boolean).join('|')
      });
    });
  });
  return rows;
}
function mergeRows(rows){
  var map={}, out=[];
  rows.forEach(function(r){
    var k=(r.asin!=='N/A')?r.asin:r.title;
    if(!map[k]){ map[k]=JSON.parse(JSON.stringify(r)); map[k].qty=0; map[k].lineTotal=0; map[k].orders=0; out.push(map[k]); }
    var m=map[k];
    m.qty+=r.qty||0; m.lineTotal+=r.lineTotal||0; m.orders++;
    if(r.flags && m.flags.indexOf(r.flags)===-1) m.flags=(m.flags?m.flags+'|':'')+r.flags;
  });
  return out.map(function(r){
    r.lineTotal=Math.round(r.lineTotal*100)/100;
    r.orderTotal=r.lineTotal;
    r.orderId=r.orders>1?(r.orders+' orders'):r.orderId;
    r.cog=r.qty?Math.round(r.lineTotal/r.qty*100)/100:null;
    return r;
  });
}
function asinUrl(a){ return (a&&a!=='N/A')?TPL.replace(/\{ASIN\}/g,encodeURIComponent(a)):null; }
function sasUrl(r){
  if(!r||!r.asin||r.asin==='N/A') return null;
  var cost=(r.cog!=null)?r.cog:(r.unitPrice!=null?r.unitPrice:null);
  return 'https://sas.selleramp.com/sas/lookup?search_term='+encodeURIComponent(r.asin)
    +'&asin='+encodeURIComponent(r.asin)
    +(cost!=null?'&sas_cost_price='+cost.toFixed(2):'')
    +'&src=ext';
}
function rowArr(r){
  var u=asinUrl(r.asin);
  var cell=u?(PLAIN?u:'=HYPERLINK("'+u+'","'+r.asin+'")'):'';
  var sas=sasUrl(r);
  var sasCell=sas?(PLAIN?sas:'=HYPERLINK("'+sas+'","SAS")'):'';
  return [r.deliverTo,r.address1,r.addressFull,r.arriving,r.orderDate,r.orderId,r.asin,cell,r.title,r.qty,r.unitPrice,r.orderTotal,r.lineTotal,r.cog,r.soldBy,r.itemsInOrder,r.flags,sasCell];
}

/* ---------- reconciliation report ---------- */
function auditBlock(orders, rows, audit, headline, cancelled){
  var issues=[];
  if(audit.pagesGaveUp.length) issues.push({sev:'bad', t:'List pages that never loaded after '+(PAGE_RETRIES+1)+' tries: page '+audit.pagesGaveUp.join(', ')+'. Orders on those pages are NOT in this run.'});
  if(audit.pageTimeouts.length) issues.push({sev:'warn', t:'List pages read after a load timeout (may be partial): page '+audit.pageTimeouts.join(', ')+'.'});
  if(audit.pageRetries.length) issues.push({sev:'ok', t:'List pages that needed a retry but then loaded: page '+audit.pageRetries.join(', ')+'.'});
  if(audit.cardErrors.length) issues.push({sev:'bad', t:audit.cardErrors.length+' order card(s) threw while being read and were salvaged rather than parsed ('+audit.cardErrors.join(', ')+') - check those orders by hand.'});
  if(audit.unparsed.length) issues.push({sev:'bad', t:audit.unparsed.length+' order(s) produced no items at all: '+audit.unparsed.join(', ')});
  if(audit.mismatches.length) issues.push({sev:'warn', t:audit.mismatches.length+' order(s) where the list and the order page disagreed - items were recovered, nothing dropped: '+audit.mismatches.map(function(m){return m.orderId+' ('+m.note+')';}).join(' · ')});
  var detFailed = rows.filter(function(r){ return /details-failed-after/.test(r.flags||''); });
  if(detFailed.length) issues.push({sev:'bad', t:detFailed.length+' row(s) came from the list only because the order page would not load.'});

  var clean = !issues.some(function(i){ return i.sev==='bad'; }) && !issues.some(function(i){ return i.sev==='warn'; });
  var h='<div style="border:1px solid '+(clean?'#bfe3bf':'#f0d8a8')+';background:'+(clean?'#f3fbf3':'#fff9ec')+';border-radius:8px;padding:10px 12px;margin-bottom:10px;font-size:11.5px">';
  h+='<strong style="font-size:12px">Completeness check</strong><br>';
  h+='Orders scanned <strong>'+orders.length+'</strong>'+(cancelled?' (plus '+cancelled+' cancelled, excluded)':'')+' · rows produced <strong>'+rows.length+'</strong> · items per order '+(orders.length?(rows.length/Math.max(1,orders.length-(cancelled||0))).toFixed(2):'0')+'<br>';
  if(headline!=null) h+='Amazon\'s own header said <strong>'+headline+'</strong> (it counts shipments, not orders)<br>';
  if(clean){ h+='<span style="color:#1d6b1d;font-weight:600">No gaps detected - every order yielded items and both readings agreed.</span>'; }
  else {
    issues.forEach(function(i){
      var col = i.sev==='bad' ? '#c00' : (i.sev==='warn' ? '#a86500' : '#555');
      h+='<div style="margin-top:5px;color:'+col+'">• '+esc(i.t)+'</div>';
    });
  }
  h+='</div>';
  return h;
}

/* ---------- results ---------- */
function render(orders, rows, filterText, headline, cancelled, audit){
  var units=rows.reduce(function(a,r){return a+(r.qty||0);},0);
  var total=rows.reduce(function(a,r){return a+(r.lineTotal||0);},0);
  var flagged=rows.filter(function(r){return r.flags;}).length;
  var h=auditBlock(orders, rows, audit, headline, cancelled);
  h+='<div style="font-size:12px;color:#555;margin-bottom:8px"><strong>'+orders.length+'</strong> orders · <strong>'+rows.length+'</strong> rows · <strong>'+units+'</strong> units · <strong>£'+total.toFixed(2)+'</strong> total'+(filterText?' · filtered on "'+esc(filterText)+'"':'')+(flagged?' · <span style="color:#c00">'+flagged+' row(s) carry a flag</span>':'')+'</div>';
  h+='<div style="overflow:auto;max-height:46vh;border:1px solid #eee;border-radius:6px"><table style="width:100%;border-collapse:collapse;font-size:11px"><thead><tr style="background:#f5f5f5;position:sticky;top:0"><th style="padding:6px;text-align:left">Deliver To</th><th style="padding:6px;text-align:left">Arriving</th><th style="padding:6px;text-align:left">ASIN</th><th style="padding:6px;text-align:left">Item</th><th style="padding:6px;text-align:center">Qty</th><th style="padding:6px;text-align:right">Unit</th><th style="padding:6px;text-align:right">Order Total</th><th style="padding:6px;text-align:right">COG</th><th style="padding:6px;text-align:center">SAS</th></tr></thead><tbody>';
  rows.forEach(function(r){
    var u=asinUrl(r.asin), s=sasUrl(r);
    h+='<tr'+(r.flags?' style="background:#fff6f6"':'')+'>'
      +'<td style="padding:5px 6px;border-top:1px solid #eee;max-width:120px;font-size:10px;color:#444">'+esc(r.address1||r.deliverTo||'')+'</td>'
      +'<td style="padding:5px 6px;border-top:1px solid #eee;white-space:nowrap;font-weight:600;color:'+(r.arriving==='No estimate shown'?'#c00':'#e07000')+'">'+esc(r.arriving)+'</td>'
      +'<td style="padding:5px 6px;border-top:1px solid #eee;font-family:monospace">'+(u?'<a href="'+esc(u)+'" target="_blank" rel="noopener" style="color:#0066c0;text-decoration:none">'+esc(r.asin)+' &#8599;</a>':esc(r.asin))+'</td>'
      +'<td style="padding:5px 6px;border-top:1px solid #eee;max-width:210px">'+esc(String(r.title||'').slice(0,70))+'</td>'
      +'<td style="padding:5px 6px;border-top:1px solid #eee;text-align:center">'+esc(r.qty)+'</td>'
      +'<td style="padding:5px 6px;border-top:1px solid #eee;text-align:right">'+(r.unitPrice==null?'—':'£'+r.unitPrice.toFixed(2))+'</td>'
      +'<td style="padding:5px 6px;border-top:1px solid #eee;text-align:right">'+(r.lineTotal==null?'—':'£'+r.lineTotal.toFixed(2))+'</td>'
      +'<td style="padding:5px 6px;border-top:1px solid #eee;text-align:right;font-weight:600">'+(r.cog==null?'—':'£'+r.cog.toFixed(2))+'</td>'
      +'<td style="padding:5px 6px;border-top:1px solid #eee;text-align:center;white-space:nowrap">'+(s?'<a href="'+esc(s)+'" target="_blank" rel="noopener" style="display:inline-block;padding:2px 7px;background:#232f3e;color:#fff;border-radius:4px;text-decoration:none;font-size:10px;font-weight:600">SAS &#8599;</a>':'—')+'</td></tr>';
  });
  h+='</tbody></table></div><div style="display:flex;gap:8px;margin-top:12px"><button id="__percy_csv" style="flex:1;padding:9px;background:#232f3e;color:#fff;border:0;border-radius:6px;cursor:pointer;font-weight:600">Download CSV</button><button id="__percy_cp" style="flex:1;padding:9px;background:#fff;color:#232f3e;border:1px solid #232f3e;border-radius:6px;cursor:pointer;font-weight:600">Copy for Sheets</button></div>';
  shell(h);
  P.querySelector('#__percy_csv').onclick=function(){
    var q=function(v){ return '"'+String(v==null?'':v).replace(/"/g,'""')+'"'; };
    var csv=[HEADERS.join(',')].concat(rows.map(function(r){ return rowArr(r).map(q).join(','); })).join('\n');
    var d=new Date();
    var stamp=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
    var blob=new Blob(['﻿'+csv],{type:'text/csv;charset=utf-8'});
    var a=document.createElement('a');
    a.href=URL.createObjectURL(blob);
    a.download='percy-prep-sheet-'+stamp+'.csv';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function(){URL.revokeObjectURL(a.href);},1000);
    this.textContent='Saved'; this.style.background='#2a7a2a';
  };
  P.querySelector('#__percy_cp').onclick=function(){
    var tsv=[HEADERS.join('\t')].concat(rows.map(function(r){ return rowArr(r).map(function(v){ return String(v==null?'':v).replace(/\t/g,' '); }).join('\t'); })).join('\n');
    var b=this;
    function fallback(){
      try{
        var ta=document.createElement('textarea');
        ta.value=tsv;
        ta.style.cssText='position:fixed;left:-9999px;top:0';
        document.body.appendChild(ta);
        ta.focus(); ta.select();
        var ok=document.execCommand('copy');
        document.body.removeChild(ta);
        b.textContent=ok?'Copied':'Copy failed';
      }catch(e){ b.textContent='Copy failed'; }
    }
    if(navigator.clipboard&&navigator.clipboard.writeText){
      navigator.clipboard.writeText(tsv).then(function(){ b.textContent='Copied'; },fallback);
    }else{ fallback(); }
  };
}

/* ---------- run ---------- */
function run(filterText, merge, fast){
  var audit={pageRetries:[], pageTimeouts:[], pagesGaveUp:[], mismatches:[], unparsed:[], cardErrors:[]};
  var t0=Date.now();
  status('Scanning order pages…');
  scanList(function(page,count){ status('Scanning order pages… page '+page+' · '+count+' orders found'); }, audit)
  .then(function(res){
    var orders=res.orders;
    if(!orders.length){ status('No orders found. Are you signed in on the right account?'); return; }
    var finish=function(details){
      var dropped=[];
      var rows=buildRows(orders,details||{},dropped,audit);
      if(filterText) rows=rows.filter(function(r){ return String(r.arriving).toLowerCase().indexOf(filterText)!==-1; });
      if(merge) rows=mergeRows(rows);
      render(orders,rows,filterText,res.headline,dropped.length,audit);
    };
    if(fast) return finish({});
    var ids=orders.filter(function(o){ return o.orderId && !o.cancelled; }).map(function(o){return o.orderId;});
    var tasks=ids.map(function(id){ return function(){ return readDetailsSure(id,0); }; });
    return pool(tasks,LANES,function(done,total){
      var el=Math.round((Date.now()-t0)/1000);
      var eta=done?Math.round((el/done)*(total-done)):0;
      status('Reading order details… '+done+' / '+total+'  ·  about '+eta+'s left');
    }).then(function(list){
      var map={};
      list.forEach(function(d){ if(d&&d.orderId) map[d.orderId]=d; });
      finish(map);
    });
  })
  .catch(function(e){ status('Something went wrong: '+(e&&e.message?e.message:e)); });
}

shell('<div style="background:#f0f7ff;border:1px solid #c0d8f0;border-radius:6px;padding:9px 12px;margin-bottom:14px;font-size:12px">Scans <strong>every page</strong> of Not Yet Dispatched in the background. Waits for each page to stop changing before reading it, reads the list card <strong>and</strong> the order page and keeps the union of both, retries anything that fails, and finishes with a <strong>completeness check</strong> so a short run is never mistaken for a complete one.</div>'
+'<label style="display:block;margin-bottom:4px;color:#555">Filter by arrival text (optional, e.g. <em>15 September</em>)</label>'
+'<input id="__percy_f" placeholder="leave blank for all" style="width:100%;padding:8px 10px;border:1px solid #ccc;border-radius:6px;box-sizing:border-box;margin-bottom:10px">'
+'<label style="display:block;margin-bottom:6px"><input type="checkbox" id="__percy_merge"> Merge duplicate ASINs into one row</label>'
+'<label style="display:block;margin-bottom:12px"><input type="checkbox" id="__percy_fast"> Fast mode (list pages only — no unit price, and no second reading to cross-check against)</label>'
+'<label style="display:block;margin-bottom:4px;color:#555">ASIN link target</label>'
+'<select id="__percy_preset" style="width:100%;padding:7px 9px;border:1px solid #ccc;border-radius:6px;box-sizing:border-box;margin-bottom:6px">'
+Object.keys(PRESETS).map(function(k){ return '<option value="'+k+'">'+PRESETS[k].label+'</option>'; }).join('')
+'<option value="custom">Custom…</option></select>'
+'<input id="__percy_tpl" value="'+esc(TPL)+'" style="width:100%;padding:7px 9px;border:1px solid #ccc;border-radius:6px;box-sizing:border-box;margin-bottom:6px;font-family:monospace;font-size:11px">'
+'<label style="display:block;margin-bottom:12px;font-size:12px"><input type="checkbox" id="__percy_plain"> Plain URLs in the CSV instead of clickable =HYPERLINK cells</label>'
+'<button id="__percy_go" style="width:100%;padding:10px;background:#232f3e;color:#fff;border:0;border-radius:6px;font-size:14px;cursor:pointer">Start</button>');

P.querySelector('#__percy_preset').onchange=function(){ var p=PRESETS[this.value]; if(p) P.querySelector('#__percy_tpl').value=p.url; };
P.querySelector('#__percy_tpl').oninput=function(){ P.querySelector('#__percy_preset').value='custom'; };
P.querySelector('#__percy_go').onclick=function(){
  TPL=P.querySelector('#__percy_tpl').value.trim()||PRESETS.addproduct.url;
  PLAIN=P.querySelector('#__percy_plain').checked;
  run(P.querySelector('#__percy_f').value.trim().toLowerCase(), P.querySelector('#__percy_merge').checked, P.querySelector('#__percy_fast').checked);
};
})();
