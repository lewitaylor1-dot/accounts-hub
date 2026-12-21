/* Acc Warmer (built from Niche Harvester): Amazon UK category slugs and price bands.
   Loaded by both the popup and the content script. */

// lowPriceFba2027: true = joins Low-Price FBA at £20 on 15 January 2027
const NH_CATEGORIES = [
  { label: 'Beauty', slug: 'beauty', match: ['beauty'], lowPriceFba2027: true },
  { label: 'Health & Personal Care', slug: 'drugstore', match: ['health', 'personal care', 'drugstore'], lowPriceFba2027: true },
  { label: 'Home & Kitchen', slug: 'kitchen', match: ['home', 'kitchen'], lowPriceFba2027: true },
  { label: 'Grocery', slug: 'grocery', match: ['grocery'], lowPriceFba2027: true },
  { label: 'Office Products', slug: 'officeproduct', match: ['office', 'stationery'], lowPriceFba2027: true },
  { label: 'Business, Industry & Science', slug: 'industrial', match: ['business', 'industrial', 'science'], lowPriceFba2027: true },
  { label: 'Books', slug: 'books', match: ['books'], lowPriceFba2027: true },
  { label: 'Pet Supplies', slug: 'pet-supplies', match: ['pet'], lowPriceFba2027: false },
  { label: 'Sports & Outdoors', slug: 'sports', match: ['sports'], lowPriceFba2027: false },
  { label: 'Toys & Games', slug: 'kids', match: ['toys'], lowPriceFba2027: false },
  { label: 'Garden & Outdoors', slug: 'outdoors', match: ['garden'], lowPriceFba2027: false },
  { label: 'Baby', slug: 'baby', match: ['baby'], lowPriceFba2027: false },
  { label: 'DIY & Tools', slug: 'diy', match: ['diy', 'tools'], lowPriceFba2027: false },
  { label: 'Electronics & Photo', slug: 'electronics', match: ['electronics', 'photo'], lowPriceFba2027: false },
  { label: 'Computers & Accessories', slug: 'computers', match: ['computers'], lowPriceFba2027: false },
  { label: 'Car & Motorbike', slug: 'automotive', match: ['automotive', 'car &', 'motorbike'], lowPriceFba2027: false },
  { label: 'Large Appliances', slug: 'appliances', match: ['appliances'], lowPriceFba2027: false },
  { label: 'Lighting', slug: 'lighting', match: ['lighting'], lowPriceFba2027: false },
  { label: 'Musical Instruments', slug: 'musical-instruments', match: ['musical'], lowPriceFba2027: false },
  { label: 'Luggage', slug: 'luggage', match: ['luggage'], lowPriceFba2027: false },
  { label: 'PC & Video Games', slug: 'videogames', match: ['video games', 'pc &'], lowPriceFba2027: false },
  { label: 'Handmade', slug: 'handmade', match: ['handmade'], lowPriceFba2027: false }
];

const NH_PRICE_BANDS = [
  { id: 'any', label: 'Any price', min: null, max: null },
  { id: 'u10', label: 'Under £10', min: 0, max: 9.99 },
  { id: '10-20', label: '£10 – £20  (Low-Price FBA from 15 Jan 2027)', min: 10, max: 20 },
  { id: '20-35', label: '£20 – £35', min: 20, max: 35 },
  { id: '35-60', label: '£35 – £60', min: 35, max: 60 },
  { id: 'o60', label: 'Over £60', min: 60, max: null }
];

const NH_LISTS = [
  { id: 'movers', label: 'Movers & Shakers', path: 'movers-and-shakers' },
  { id: 'new', label: 'New Releases', path: 'new-releases' },
  { id: 'best', label: 'Best Sellers', path: 'bestsellers' }
];

function nhListUrl(listPath, slug) {
  return 'https://www.amazon.co.uk/gp/' + listPath + '/' + slug + '/';
}

function nhBand(id) {
  return NH_PRICE_BANDS.find((b) => b.id === id) || NH_PRICE_BANDS[0];
}

// is this product in the category? (from its breadcrumb root or its main Best Sellers Rank category)
function nhInCategory(cat, names) {
  if (!cat || !cat.match) return true; const txt = (names || []).filter(Boolean).map((x) => String(x).toLowerCase());
  if (!txt.length) return true; // nothing to go on: don't skip it
  return txt.some((t) => cat.match.some((w) => t.includes(w)));
}

function nhCategory(slug) {
  return NH_CATEGORIES.find((c) => c.slug === slug) || null;
}

// The Google half: searches opened in tabs when a run finishes, shaped by what you picked
function nhGoogleSearches(cat, band, kw) {
  const c = cat ? cat.label : 'Amazon UK';
  const subj = kw ? kw + ' (' + c + ')' : c;
  const priced = band && (band.min !== null || band.max !== null) ? ' ' + band.label.split('  (')[0].replace(/\s+/g, ' ') : '';
  const yr = new Date().getFullYear() + (new Date().getMonth() >= 10 ? 1 : 0);
  const q = [
    ['Growing sub-niches', (kw || c) + ' trending products UK ' + yr + priced],
    ['UK trade distribution', (kw || c) + ' wholesale distributor UK trade account brands'],
    ['Seasonality and buying windows', (kw || c) + ' seasonal demand UK peak months buying'],
    ['Hazmat, gating and restrictions', 'Amazon UK ' + (kw || c) + ' hazmat dangerous goods gated category approval'],
    ['Google Trends', null, 'https://trends.google.com/trends/explore?geo=GB&date=today%2012-m&q=' + encodeURIComponent(kw || c)]
  ];
  if (cat && cat.lowPriceFba2027) q.push(['Low-Price FBA £20 change', 'Amazon Low-Price FBA £20 threshold 15 January 2027 ' + c + ' fees']);
  return q.map(([label, query, url]) => ({ label, url: url || 'https://www.google.co.uk/search?q=' + encodeURIComponent(query) + '&hl=en-GB&gl=uk' }));
}
