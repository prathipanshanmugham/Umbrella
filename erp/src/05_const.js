/* =====================================================================
   Reference lists
   ===================================================================== */
Object.assign(IC, {
  home: '<path d="M4 11 12 4l8 7"/><path d="M6 9.5V20h12V9.5"/><path d="M10 20v-5h4v5"/>',
  cal: '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/><path d="M8 14h3M8 17h6"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2.5h-15z"/><path d="M10 21h4"/>',
  lock: '<rect x="5" y="10.5" width="14" height="9.5" rx="2.2"/><path d="M8 10.500V8a4 4 0 0 1 8 0v2.500"/>',
  shield: '<path d="M12 3 4.5 6v5.5c0 4.4 3.1 8.2 7.5 9.5 4.4-1.3 7.5-5.1 7.5-9.5V6z"/><path d="M9 11h6M9 14.5h4"/>',
  rocket: '<path d="M12 3c3.5 2 5 5.500 5 9l-2 4H9l-2-4c0-3.500 1.500-7 5-9z"/><circle cx="12" cy="10" r="1.600"/><path d="M9 19l-1.500 2.500M15 19l1.500 2.500M12 18.500V22"/>',
  tool: '<path d="M14.500 6.500a4 4 0 0 0-5.300 5.100L4 16.800V20h3.200l5.200-5.200a4 4 0 0 0 5.100-5.300L15 12l-3-3z"/>',
  count: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 3h6v3H9z"/><path d="m8.500 12 1.500 1.500 2.500-3M14.500 12h1.500M8.500 17h7"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v2.500M12 18.500V21M3 12h2.500M18.500 12H21M5.600 5.600l1.800 1.800M16.600 16.600l1.800 1.800M5.600 18.400l1.800-1.800M16.600 7.400l1.800-1.800"/>',
  life: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.500"/><path d="m5.600 5.600 4 4M14.400 14.400l4 4M18.400 5.600l-4 4M9.600 14.400l-4 4"/>',
  flag: '<path d="M5 21V4M5 4.500h12l-2.500 4 2.500 4H5"/>',
  pin: '<path d="M12 21s-6.500-5.700-6.500-11a6.500 6.500 0 0 1 13 0c0 5.300-6.500 11-6.500 11z"/><circle cx="12" cy="10" r="2.300"/>',
  save: '<path d="M5 4h11l3 3v13H5z"/><path d="M8 4v5h7V4M8 20v-6h8v6"/>',
  right: '<path d="m9 5 7 7-7 7"/>', down: '<path d="m5 9 7 7 7-7"/>', left: '<path d="m15 5-7 7 7 7"/>',
  tick: '<path d="m5 12.500 4.500 4.500L19 7.500"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.700 0l3-3A4 4 0 0 0 13 5.300l-1 1M14 10a4 4 0 0 0-5.700 0l-3 3a4 4 0 0 0 5.700 5.700l1-1"/>',
  invoice: '<path d="M6 3h12v18l-2.500-1.600L13 21l-2.500-1.600L8 21l-2-1.300z"/><path d="M9 8h6M9 11.500h6M9 15h3"/>',
  swap: '<path d="M4 8h14l-3.500-3.500M20 16H6l3.500 3.500"/>',
  heart: '<path d="M12 20S4 15.500 4 9.500A4.300 4.300 0 0 1 12 7a4.300 4.300 0 0 1 8 2.500c0 6-8 10.500-8 10.500z"/>',
  target: '<circle cx="12" cy="12" r="8.500"/><circle cx="12" cy="12" r="4.500"/><circle cx="12" cy="12" r=".8"/>',
  photo: '<rect x="3" y="5" width="18" height="14" rx="2.500"/><circle cx="8.500" cy="10" r="1.600"/><path d="M4 17.500l5-4.500 3.500 3 3.500-4 4.500 5"/>',
  eye: '<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="2.800"/>',
});

/* modules = what a role can be given (none / view / edit) */
const APP_VER = '13.2';   // the same number stands in server/server.py
const MODULES = [
  { k: 'dashboard', l: 'Home', i: 'home', g: 'Home' },
  { k: 'ceo', l: 'CEO report', i: 'report', g: 'Home' },
  { k: 'daily', l: 'Daily report', i: 'cal', g: 'Home' },
  { k: 'learn', l: 'Learn', i: 'help', g: 'Home' },
  { k: 'oms', l: 'Orders', i: 'truck', g: 'Orders' },
  { k: 'packing', l: 'Pack & record', i: 'video', g: 'Orders' },
  { k: 'claims', l: 'Returns & claims', i: 'undo', g: 'Orders' },
  { k: 'cases', l: 'Marketplace cases', i: 'flag', g: 'Orders' },
  { k: 'catalogue', l: 'Products', i: 'grid', g: 'Products' },
  { k: 'calculator', l: 'Calculators', i: 'calc', g: 'Products' },
  { k: 'inventory', l: 'Stock & buying', i: 'box', g: 'Stock' },
  { k: 'making', l: 'Make & assemble', i: 'tool', g: 'Stock' },
  { k: 'brands', l: 'Brands, trademarks & launches', i: 'tag', g: 'Brands' },
  { k: 'marketing', l: 'Ads & offers', i: 'mega', g: 'Brands' },
  { k: 'customers', l: 'Customers & reviews', i: 'star', g: 'Customers' },
  { k: 'support', l: 'Customer help desk', i: 'life', g: 'Customers' },
  { k: 'd2c', l: 'Repeat buyers', i: 'heart', g: 'Customers' },
  { k: 'finance', l: 'Money', i: 'rupee', g: 'Money' },
  { k: 'recon', l: 'Auto-match', i: 'repeat', g: 'Money' },
  { k: 'reports', l: 'Reports', i: 'chart', g: 'Money' },
  { k: 'chat', l: 'Team chat & tasks', i: 'chat', g: 'Team' },
  { k: 'hr', l: 'People, attendance & pay', i: 'users', g: 'Team' },
  { k: 'checkin', l: 'Check in / out', i: 'clock', g: 'Team' },
  { k: 'locations', l: 'Places', i: 'pin', g: 'Team' },
  { k: 'connections', l: 'Company & connections', i: 'gear', g: 'Settings' },
  { k: 'approvals', l: 'Approvals & bin', i: 'check', g: 'Settings' },
  { k: 'users', l: 'Logins & roles', i: 'key', g: 'Settings' },
  { k: 'logs', l: 'History', i: 'log', g: 'Settings' },
];
const MOD = Object.fromEntries(MODULES.map(m => [m.k, m]));
const FIN_SECTIONS = [['pnl', 'Profit & loss and tax'], ['sales', 'Sales list'], ['expenses', 'Expenses'], ['recurring', 'Repeating bills'], ['payouts', 'Marketplace payouts'], ['accounts', 'Bank & cash'], ['assets', 'Assets & equipment']];
const ABILITIES = [
  ['overview', 'See the company overview', 'Sales, profit and stock value for the whole company on Home.'],
  ['costs', 'See cost prices and profit', 'When off, cost and profit columns are hidden everywhere.'],
  ['export', 'Export and copy data', 'Download files and copy tables.'],
  ['approveDelete', 'Delete directly and approve deletions', 'Others send a delete request that needs approval.'],
  ['salaries', 'See salaries and payroll', 'When off, People shows names and attendance only.'],
];
const ALL_EDIT = Object.fromEntries(MODULES.map(m => [m.k, 'edit']));
const ALL_NONE = Object.fromEntries(MODULES.map(m => [m.k, 'none']));
const SEC_ON = Object.fromEntries(FIN_SECTIONS.map(s => [s[0], true])), SEC_OFF = Object.fromEntries(FIN_SECTIONS.map(s => [s[0], false]));
const AB = o => ({ overview: false, costs: false, export: false, approveDelete: false, salaries: false, ...o });
/* share = the level the person needs on the page itself for this role to work */
const DEFAULT_ROLE_DEFS = {
  manager: { label: 'Manager', share: 'admin', modules: { ...ALL_EDIT, users: 'view', logs: 'view', ceo: 'view' }, sections: SEC_ON, abilities: AB({ overview: true, costs: true, export: true, approveDelete: true }) },
  accounts: { label: 'Accounts', share: 'admin', modules: { ...ALL_NONE, dashboard: 'view', daily: 'view', learn: 'view', oms: 'view', claims: 'edit', catalogue: 'view', calculator: 'view', inventory: 'edit', brands: 'view', customers: 'view', finance: 'edit', recon: 'edit', reports: 'view', chat: 'edit', hr: 'view', checkin: 'view', locations: 'view', approvals: 'view' }, sections: SEC_ON, abilities: AB({ overview: true, costs: true, export: true, salaries: true }) },
  staff: { label: 'Staff (packing & stock)', share: 'interact', modules: { ...ALL_NONE, dashboard: 'view', daily: 'view', learn: 'view', oms: 'edit', packing: 'edit', claims: 'edit', cases: 'view', catalogue: 'view', inventory: 'edit', making: 'edit', brands: 'view', customers: 'edit', support: 'edit', chat: 'edit', checkin: 'view', locations: 'view', approvals: 'view' }, sections: SEC_OFF, abilities: AB({}) },
  listing: { label: 'Catalogue & marketing', share: 'interact', modules: { ...ALL_NONE, dashboard: 'view', learn: 'view', oms: 'view', cases: 'edit', catalogue: 'edit', calculator: 'view', inventory: 'view', brands: 'edit', marketing: 'edit', customers: 'edit', support: 'edit', d2c: 'view', chat: 'edit', checkin: 'view', locations: 'view', approvals: 'view' }, sections: SEC_OFF, abilities: AB({}) },
};
const SWATCHES = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8'];
const VERTICALS = ['Watches', 'Watch straps & bracelets', 'Jewellery', 'Apparel', 'Traditional wear & sarees', 'Kidswear', 'Loungewear & nightwear', 'Workwear & techwear', 'Footwear', 'Leather goods', 'Bags & wallets', 'Beachwear & swim', 'Eyewear', 'Consumer electronics', 'Home & lifestyle', 'Beauty & personal care', 'Other'];
const BRAND_CATS = VERTICALS;
const PROD_CATS = ['Watch bracelet', 'Watch strap', 'Watch', 'Watch accessory', 'Earrings', 'Necklace', 'Bracelet', 'Ring', 'Saree', 'Blouse', 'Kurta', 'Dhoti / veshti', 'Shirt', 'T-shirt', 'Dress', 'Co-ord set', 'Trousers', 'Nightwear', 'Swimwear', 'Sneakers', 'Shoes', 'Sandals & flip-flops', 'Bag', 'Wallet', 'Belt', 'Leather hide', 'Sunglasses', 'Gadget', 'Accessory', 'Raw material', 'Packaging', 'Other'];
/* GST from 22 Sep 2025: 0 / 3 / 5 / 18 / 40. Clothes and footwear switch at ₹2,500 a piece or pair (price without GST). */
const GST_RATES = [0, 3, 5, 18, 40];
const GST_RULES = [['fixed', 'One rate, whatever the price'], ['apparel', 'Clothes: 5% up to ₹2,500 a piece, 18% above'], ['footwear', 'Footwear: 5% up to ₹2,500 a pair, 18% above']];
const GST_SLAB = { limit: 2500, low: 5, high: 18 };
const VERTICAL_TAX = {   // sensible starting points; the accountant has the last word
  'Watches': ['fixed', 18, '9102'], 'Watch straps & bracelets': ['fixed', 18, '9113'], 'Jewellery': ['fixed', 3, '7117'], 'Apparel': ['apparel', 5, '6109'], 'Traditional wear & sarees': ['fixed', 5, '5007'],
  'Kidswear': ['apparel', 5, '6111'], 'Loungewear & nightwear': ['apparel', 5, '6108'], 'Workwear & techwear': ['apparel', 5, '6203'], 'Footwear': ['footwear', 5, '6403'], 'Leather goods': ['fixed', 18, '4205'],
  'Bags & wallets': ['fixed', 18, '4202'], 'Beachwear & swim': ['apparel', 5, '6112'], 'Eyewear': ['fixed', 18, '9004'], 'Consumer electronics': ['fixed', 18, '8518'], 'Home & lifestyle': ['fixed', 18, ''], 'Beauty & personal care': ['fixed', 18, '3304'],
};
/* a kurta under a saree brand, shoes under a clothing brand: the kind of product decides, then the brand's line */
const CLOTH = h => ['apparel', 5, h], KIND_TAX = {
  'Watch bracelet': ['fixed', 18, '9113'], 'Watch strap': ['fixed', 18, '9113'], Watch: ['fixed', 18, '9102'], Earrings: ['fixed', 3, '7117'], Necklace: ['fixed', 3, '7117'], Bracelet: ['fixed', 3, '7117'], Ring: ['fixed', 3, '7117'], Saree: ['fixed', 5, '5007'], 'Dhoti / veshti': ['fixed', 5, '5208'],
  Blouse: CLOTH('6206'), Kurta: CLOTH('6211'), Shirt: CLOTH('6205'), 'T-shirt': CLOTH('6109'), Dress: CLOTH('6204'), 'Co-ord set': CLOTH('6204'), Trousers: CLOTH('6203'), Nightwear: CLOTH('6108'), Swimwear: CLOTH('6112'), Sneakers: ['footwear', 5, '6404'], Shoes: ['footwear', 5, '6403'], 'Sandals & flip-flops': ['footwear', 5, '6402'], Bag: ['fixed', 18, '4202'], Wallet: ['fixed', 18, '4202'], Belt: ['fixed', 18, '4203'], Sunglasses: ['fixed', 18, '9004'],
};
const taxStart = (vertical, kind) => KIND_TAX[kind] || VERTICAL_TAX[vertical] || ['fixed', 18, ''];
const LIST_STATUS = [['none', 'Not listed'], ['draft', 'Draft'], ['live', 'Live'], ['inactive', 'Inactive'], ['suppressed', 'Blocked / suppressed']];

/* one status ladder for every order, whichever channel it came from */
const ORDER_STATUS = [['quote', 'Quote'], ['new', 'New'], ['making', 'Being made'], ['packed', 'Packed'], ['transit', 'Shipped'], ['delivered', 'Delivered'], ['returned', 'Returned'], ['rto', 'Came back undelivered'], ['cancelled', 'Cancelled']];
const ST_LABEL = Object.fromEntries(ORDER_STATUS);
const ST_TONE = { quote: 't-neu', new: 't-info', making: 't-acc', packed: 't-acc', transit: 't-warn', delivered: 't-good', returned: 't-bad', rto: 't-bad', cancelled: 't-neu' };
const OPEN_ST = ['new', 'making', 'packed'];              // still in the building: reserves stock
const SHIPPED_ST = ['transit', 'delivered', 'returned', 'rto'];  // left the building: stock out, sale counted
const SALE_STATUS = ORDER_STATUS, SALE_TONE = ST_TONE;
const saleLabel = k => ST_LABEL[k] || k;
const PAY_KIND = [['prepaid', 'Prepaid'], ['cod', 'Cash on delivery']];

const EXP_CATS = ['Advertising', 'Salaries & wages', 'Rent & utilities', 'Logistics & courier', 'Packaging material', 'Software & subscriptions', 'Professional fees', 'Trademark & legal', 'Photography & content', 'Insurance', 'Loan & EMI', 'Travel', 'Bank & payment charges', 'Repairs', 'Office & misc', 'Other'];
const CHANNELS = ['Amazon Sponsored Products', 'Amazon Sponsored Brands', 'Flipkart Ads', 'Meesho Ads', 'Myntra Ads', 'Meta Ads', 'Google Ads', 'Influencer', 'Email / WhatsApp', 'Deal / coupon', 'Other'];
const CAMP_STATUS = [['planned', 'Planned'], ['live', 'Live'], ['paused', 'Paused'], ['ended', 'Ended']];
const REV_STATUS = [['new', 'Needs reply'], ['replied', 'Replied'], ['escalated', 'Escalated'], ['resolved', 'Resolved']];
/* [key, label, sign on good stock, made-by-the-system] */
const MOVE_TYPES = [['purchase', 'Stock in (bought)', 1], ['adjust_add', 'Add stock (correction)', 1], ['adjust_remove', 'Remove stock (correction)', -1], ['damaged', 'Got damaged', -1], ['repair_back', 'Repaired: back to good stock', 1], ['scrap', 'Throw away damaged stock', 0], ['sample', 'Given away (sample, gift, photo shoot)', -1], ['supplier_return', 'Sent back to the supplier', -1], ['reject_in', 'Rejected on delivery', 0, 1], ['count', 'Stock count', 0, 1], ['transfer_out', 'Moved to another place', -1, 1], ['transfer_in', 'Moved in from another place', 1, 1], ['make_in', 'Made / assembled', 1, 1], ['make_out', 'Used to make something', -1, 1]];
const DMG_TYPES = { damaged: 1, reject_in: 1, repair_back: -1, scrap: -1 };
const LOSS_TYPES = { damaged: 1, adjust_remove: 1, sample: 1 };   // cost of these goes to P&L as stock lost (repairs come back)
const UNITS = ['pcs', 'sq ft', 'sq m', 'm', 'ft', 'inch', 'kg', 'g', 'L', 'ml', 'set', 'pair', 'roll', 'sheet', 'hide', 'box', 'dozen', 'carton', 'bundle', 'yard', 'other…'];
const DIM_UNITS = [['in', 'inches', 1 / 144], ['cm', 'cm', 1 / 929.0304], ['ft', 'feet', 1]];
const PAY_MODES = ['UPI', 'Bank transfer', 'Cash', 'Card', 'Cheque', 'Auto-debit'];
const RET_KIND = [['customer', 'Customer sent it back'], ['rto', 'Never delivered (RTO)'], ['exchange', 'Exchange']];
const CLAIM_COND = [['good', 'Good, can sell again'], ['damaged', 'Damaged'], ['used', 'Used / worn'], ['wrong', 'Wrong item sent back'], ['missing', 'Empty / never arrived']];
const CLAIM_STATUS = [['none', 'No claim needed'], ['to_file', 'To file'], ['filed', 'Filed, waiting'], ['approved', 'Approved'], ['paid', 'Money received'], ['rejected', 'Rejected']];
const ACCT_TYPES = [['bank', 'Bank account'], ['cash', 'Cash box'], ['wallet', 'Wallet / gateway'], ['card', 'Credit card / overdraft']];
const TX_TYPES = [['in', 'Money in'], ['out', 'Money out'], ['transfer', 'Transfer to another account']];
const TX_CATS = ['Owner’s money in', 'Owner’s money out', 'Loan received', 'Loan principal repaid', 'GST paid', 'TDS / income tax paid', 'PF, ESI or PT paid', 'Tax refund', 'Deposit paid', 'Deposit returned', 'Bank interest', 'Courier charges already counted on orders', 'Other'];
const OFFER_TYPES = [['discount', 'Price discount'], ['coupon', 'Coupon code'], ['deal', 'Lightning / daily deal'], ['bundle', 'Bundle / combo'], ['freebie', 'Free gift or shipping']];
const EMP_STATUS = [['candidate', 'Candidate'], ['offered', 'Offer sent'], ['onboarding', 'Joining'], ['active', 'Working'], ['notice', 'On notice'], ['exited', 'Left']];
const EMP_TYPES = ['Full time', 'Part time', 'Intern', 'Contract', 'Daily wage'];
const DEPTS = ['Operations', 'Warehouse', 'Catalogue & content', 'Customer support', 'Marketing', 'Finance', 'Design & making', 'Management', 'Other'];
const PAYITEM_TYPES = [['incentive', 'Incentive'], ['bonus', 'Bonus'], ['overtime', 'Overtime'], ['advance', 'Salary advance (deducted)'], ['deduction', 'Other deduction'], ['reimbursement', 'Reimbursement']];
const ATT_STATUS = [['present', 'Present'], ['half', 'Half day'], ['leave', 'Paid leave'], ['unpaid', 'Unpaid leave'], ['absent', 'Absent'], ['holiday', 'Holiday'], ['wfh', 'Work from home']];
const LEAVE_KINDS = [['casual', 'Casual'], ['sick', 'Sick'], ['earned', 'Earned'], ['unpaid', 'Unpaid']];
const ONBOARD_DOCS = ['Offer letter signed', 'ID proof collected', 'Address proof collected', 'Bank details collected', 'PAN collected', 'Photo collected', 'Emergency contact', 'ERP login created', 'Induction done'];
const OFFBOARD_STEPS = ['Resignation / exit letter', 'Handover done', 'Assets returned', 'ERP login removed', 'Full & final paid', 'Experience letter given'];
const THEMES = [['light', 'Light'], ['dark', 'Dark'], ['auto', 'Match my device']];
const FREQ = [['monthly', 'Monthly', 1], ['quarterly', 'Quarterly', 3], ['halfyearly', 'Half-yearly', 6], ['yearly', 'Yearly', 12], ['weekly', 'Weekly', 0]];
const ASSET_CATS = [['it', 'Computers & IT', 'wdv', 40], ['furniture', 'Furniture & fixtures', 'wdv', 10], ['plant', 'Machinery & equipment', 'wdv', 15], ['photo', 'Photography equipment', 'wdv', 15], ['office', 'Office equipment', 'wdv', 15], ['vehicle', 'Vehicles', 'wdv', 15], ['software', 'Software & licences', 'wdv', 25], ['other', 'Other', 'slm', 20]];
const ASSET_STATUS = [['in_use', 'In use'], ['idle', 'Spare / idle'], ['repair', 'In repair'], ['disposed', 'Sold / scrapped']];
const PO_STATUS = [['draft', 'Draft'], ['ordered', 'Ordered'], ['partial', 'Partly received'], ['received', 'Received'], ['cancelled', 'Cancelled']];
const PO_TONE = { draft: 't-neu', ordered: 't-info', partial: 't-warn', received: 't-good', cancelled: 't-neu' };
const JOB_STATUS = [['planned', 'Planned'], ['making', 'Being made'], ['qc', 'Checking quality'], ['done', 'Done'], ['cancelled', 'Cancelled']];
const JOB_TONE = { planned: 't-neu', making: 't-info', qc: 't-warn', done: 't-good', cancelled: 't-neu' };
const TM_STAGE = [['idea', 'Not filed'], ['filed', 'Filed'], ['objected', 'Objected (reply needed)'], ['replied', 'Replied, waiting'], ['hearing', 'Hearing'], ['accepted', 'Accepted / advertised'], ['opposed', 'Opposed'], ['registered', 'Registered'], ['refused', 'Refused'], ['dropped', 'Dropped']];
const TM_TONE = { idea: 't-neu', filed: 't-info', objected: 't-bad', replied: 't-warn', hearing: 't-warn', accepted: 't-acc', opposed: 't-bad', registered: 't-good', refused: 't-bad', dropped: 't-neu' };
const RENEW_KIND = [['domain', 'Domain name'], ['dsc', 'Digital signature'], ['licence', 'Licence / registration'], ['insurance', 'Insurance'], ['hosting', 'Hosting & software'], ['certificate', 'Test / quality certificate'], ['agreement', 'Rent or other agreement'], ['other', 'Other']];
const CASE_KIND = [['blocked', 'Listing blocked'], ['andon', 'Andon / quality stop'], ['atoz', 'A-to-z / buyer claim'], ['ip', 'IP complaint'], ['health', 'Account health / policy'], ['payment', 'Payment short'], ['shipment', 'Lost or damaged shipment'], ['other', 'Other']];
const CASE_STATUS = [['open', 'To do'], ['waiting', 'Waiting for them'], ['won', 'Won'], ['lost', 'Lost'], ['closed', 'Closed']];
const CASE_TONE = { open: 't-bad', waiting: 't-warn', won: 't-good', lost: 't-neu', closed: 't-neu' };
const TICKET_KIND = ['Where is my order', 'Return or refund', 'Damaged or wrong item', 'Size or fit', 'Warranty', 'Product question', 'Bulk / wholesale', 'Other'];
const TICKET_STATUS = [['open', 'To answer'], ['waiting', 'Waiting for customer'], ['solved', 'Solved']];
const TICKET_TONE = { open: 't-bad', waiting: 't-warn', solved: 't-good' };
const LAUNCH_STEPS = [['Name checked & trademark filed', 60], ['Domain and social handles taken', 55], ['Supplier fixed, sample approved', 45], ['Cost, MRP and price set', 40], ['GST rate & HSN checked with the accountant', 40], ['Label, MRP sticker and packaging ready', 30], ['First stock ordered', 30], ['Product photos and size chart done', 20], ['Titles, bullets and keywords written', 15], ['Listings live on each marketplace', 7], ['Stock received and counted', 5], ['Ads and launch offer set up', 3], ['Reviews and returns watched for 14 days', -14]];
/* state names with their GST codes (the first two digits of a GSTIN) */
const STATE_CODE = { 'Jammu & Kashmir': '01', 'Himachal Pradesh': '02', 'Punjab': '03', 'Chandigarh': '04', 'Uttarakhand': '05', 'Haryana': '06', 'Delhi': '07', 'Rajasthan': '08', 'Uttar Pradesh': '09', 'Bihar': '10', 'Sikkim': '11', 'Arunachal Pradesh': '12', 'Nagaland': '13', 'Manipur': '14', 'Mizoram': '15', 'Tripura': '16', 'Meghalaya': '17', 'Assam': '18', 'West Bengal': '19', 'Jharkhand': '20', 'Odisha': '21', 'Chhattisgarh': '22', 'Madhya Pradesh': '23', 'Gujarat': '24', 'Dadra & Nagar Haveli and Daman & Diu': '26', 'Maharashtra': '27', 'Karnataka': '29', 'Goa': '30', 'Lakshadweep': '31', 'Kerala': '32', 'Tamil Nadu': '33', 'Puducherry': '34', 'Andaman & Nicobar': '35', 'Telangana': '36', 'Andhra Pradesh': '37', 'Ladakh': '38' };
const STATES = Object.keys(STATE_CODE).sort();
const STATE_ALIAS = { 'orissa': 'Odisha', 'pondicherry': 'Puducherry', 'jammu and kashmir': 'Jammu & Kashmir', 'jammu & kashmir': 'Jammu & Kashmir', 'andaman and nicobar islands': 'Andaman & Nicobar', 'uttaranchal': 'Uttarakhand', 'new delhi': 'Delhi', 'nct of delhi': 'Delhi', 'tamilnadu': 'Tamil Nadu', 'dadra and nagar haveli and daman and diu': 'Dadra & Nagar Haveli and Daman & Diu', 'daman and diu': 'Dadra & Nagar Haveli and Daman & Diu', 'dadra and nagar haveli': 'Dadra & Nagar Haveli and Daman & Diu', 'chattisgarh': 'Chhattisgarh' };
const COUNTRIES = ['India', 'United States', 'United Kingdom', 'United Arab Emirates', 'Singapore', 'Australia', 'Canada', 'Germany', 'France', 'Saudi Arabia', 'Malaysia', 'Sri Lanka', 'Nepal', 'Other'];

/* Fee cards. zeroBelow = no commission at or below this price; closing = [price up to, ₹]. Checked Dec 2026 where the marketplace publishes them; the rest are examples to replace. */
const CARD_KEYS = ['commission', 'zeroBelow', 'closing', 'shipBase', 'shipExtra', 'collection', 'gstOnFees', 'tcs', 'tds', 'returnFee', 'rtoFee', 'cats'];
const FASHION_ZERO = { 'Apparel': 0, 'Traditional wear & sarees': 0, 'Kidswear': 0, 'Loungewear & nightwear': 0, 'Workwear & techwear': 0, 'Beachwear & swim': 0, 'Footwear': 0, 'Watches': 0, 'Watch straps & bracelets': 0, 'Jewellery': 0, 'Bags & wallets': 0, 'Eyewear': 0 };
const DEFAULT_PLATFORMS = [
  { key: 'amazon', name: 'Amazon', code: 'AMZ', idLabel: 'ASIN', color: 'c2', on: true, slaDays: 2, payDays: 7, commission: 10, zeroBelow: 1000, closing: [[300, 21], [500, 27], [1000, 33], [0, 63]], shipBase: 55, shipExtra: 20, collection: 0, gstOnFees: 18, tcs: 0.5, tds: 0.1, returnFee: 65, rtoFee: 0, cats: {} },
  { key: 'flipkart', name: 'Flipkart', code: 'FK', idLabel: 'FSN', color: 'c6', on: true, slaDays: 2, payDays: 7, commission: 10, zeroBelow: 1000, closing: [[300, 15], [500, 20], [1000, 30], [0, 45]], shipBase: 50, shipExtra: 20, collection: 2, gstOnFees: 18, tcs: 0.5, tds: 0.1, returnFee: 75, rtoFee: 0, cats: FASHION_ZERO },
  { key: 'meesho', name: 'Meesho', code: 'MSH', idLabel: 'Catalog ID', color: 'c4', on: true, slaDays: 2, payDays: 7, commission: 0, zeroBelow: 0, closing: [], shipBase: 0, shipExtra: 0, collection: 0, gstOnFees: 18, tcs: 0.5, tds: 0.1, returnFee: 160, rtoFee: 0, cats: {} },
  { key: 'myntra', name: 'Myntra', code: 'MYN', idLabel: 'Style ID', color: 'c3', on: false, slaDays: 2, payDays: 15, commission: 18, zeroBelow: 0, closing: [], shipBase: 55, shipExtra: 20, collection: 0, gstOnFees: 18, tcs: 0.5, tds: 0.1, returnFee: 90, rtoFee: 0, cats: {} },
  { key: 'ajio', name: 'Ajio', code: 'AJO', idLabel: 'Product code', color: 'c5', on: false, slaDays: 3, payDays: 30, commission: 18, zeroBelow: 0, closing: [], shipBase: 55, shipExtra: 20, collection: 0, gstOnFees: 18, tcs: 0.5, tds: 0.1, returnFee: 90, rtoFee: 0, cats: {} },
  { key: 'nykaa', name: 'Nykaa Fashion', code: 'NYK', idLabel: 'SKU ID', color: 'c4', on: false, slaDays: 3, payDays: 30, commission: 20, zeroBelow: 0, closing: [], shipBase: 0, shipExtra: 0, collection: 0, gstOnFees: 18, tcs: 0.5, tds: 0.1, returnFee: 0, rtoFee: 0, cats: {} },
  { key: 'tatacliq', name: 'Tata CLiQ', code: 'CLQ', idLabel: 'Product code', color: 'c8', on: false, slaDays: 3, payDays: 30, commission: 18, zeroBelow: 0, closing: [], shipBase: 0, shipExtra: 0, collection: 0, gstOnFees: 18, tcs: 0.5, tds: 0.1, returnFee: 0, rtoFee: 0, cats: {} },
  { key: 'snapdeal', name: 'Snapdeal', code: 'SD', idLabel: 'SUPC', color: 'c7', on: false, slaDays: 2, payDays: 15, commission: 10, zeroBelow: 0, closing: [[0, 20]], shipBase: 55, shipExtra: 25, collection: 2, gstOnFees: 18, tcs: 0.5, tds: 0.1, returnFee: 60, rtoFee: 0, cats: {} },
  { key: 'jiomart', name: 'JioMart', code: 'JIO', idLabel: 'Product ID', color: 'c3', on: false, slaDays: 2, payDays: 15, commission: 10, zeroBelow: 0, closing: [], shipBase: 55, shipExtra: 25, collection: 0, gstOnFees: 18, tcs: 0.5, tds: 0.1, returnFee: 60, rtoFee: 0, cats: {} },
  { key: 'website', name: 'Own website', code: 'WEB', idLabel: 'Page link', color: 'c1', on: true, slaDays: 2, payDays: 3, commission: 0, zeroBelow: 0, closing: [], shipBase: 70, shipExtra: 30, collection: 2, gstOnFees: 18, tcs: 0, tds: 0, returnFee: 90, rtoFee: 90, cats: {} },
  { key: 'direct', name: 'Direct / WhatsApp', code: 'DIR', idLabel: 'Ref', color: 'c7', on: true, slaDays: 5, payDays: 0, commission: 0, zeroBelow: 0, closing: [], shipBase: 0, shipExtra: 0, collection: 0, gstOnFees: 18, tcs: 0, tds: 0, returnFee: 0, rtoFee: 0, cats: {} },
  { key: 'wholesale', name: 'Wholesale / B2B', code: 'B2B', idLabel: 'Ref', color: 'c8', on: false, slaDays: 7, payDays: 0, commission: 0, zeroBelow: 0, closing: [], shipBase: 0, shipExtra: 0, collection: 0, gstOnFees: 18, tcs: 0, tds: 0, returnFee: 0, rtoFee: 0, cats: {} },
];
const D2C_KEYS = ['website', 'direct', 'wholesale'];   // we invoice these ourselves
/* the logo: an umbrella with ten red panels; the handle takes the colour of the text */
const MARK = '<svg class="mark" viewBox="34 19 572 398.5" aria-hidden="true"><path class="mk" d="M305.4 318.0L34.0 318.0Q90.9 281.7 46.6 233.9ZM294.4 304.9L49.4 225.3Q113.3 212.7 86.0 153.5ZM299.7 297.7L91.3 146.3Q156.0 154.0 148.3 89.3ZM306.9 292.4L155.5 84.0Q214.7 111.3 227.3 47.4ZM315.5 289.6L235.9 44.6Q283.7 88.9 315.5 32.0ZM324.5 289.6L324.5 32.0Q356.3 88.9 404.1 44.6ZM333.1 292.4L412.7 47.4Q425.3 111.3 484.5 84.0ZM340.3 297.7L491.7 89.3Q484.0 154.0 548.7 146.3ZM345.6 304.9L554.0 153.5Q526.7 212.7 590.6 225.3ZM334.6 318.0L593.4 233.9Q549.1 281.7 606.0 318.0Z"/><path class="mh" stroke-width="15" d="M320 318V380a30 30 0 0 0 60 0v-8"/><circle cx="320" cy="318" r="14"/><circle cx="320" cy="29" r="10"/></svg>';
