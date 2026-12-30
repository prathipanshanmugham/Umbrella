# Umbrella Fashion ERP: how version 13 works (30 Dec 2026)

The same page runs in two places: inside Claude, and on the company's own server ([server.md](server.md)). Version 11 (24 Dec) was a full rebuild: new calculations, new storage, new menu. Version 12 adds calculators, a minimum margin and proper sizes and colours. Version 13 matches files by itself, closes the month, fetches from shops and couriers, and rings on the phone.

## Auto-match (new in version 13)

Money → Auto-match takes any file, several at once, zips too. The ERP sees what each one is and matches it:

| File | What happens by itself |
|---|---|
| Payment files (Amazon flat file V2 and date-range report, Flipkart workbook with all its sheets, Meesho with ads and referral sheets, other marketplaces by their column names) | Every order gets its real fees, one payout per bank credit, ads and charges become expenses, a case opens for money that is missing |
| Razorpay and other gateways, cash on delivery from the courier | The same for the own website. Shipping stays an estimate until the courier's bill comes |
| Courier bill | Real shipping cost per order, and parcels billed heavier than the products weigh |
| Bank statement (HDFC, ICICI, SBI, Axis, Kotak, IOB, BoB, Union, PNB, Indian, Federal and others; .xls, .xlsx, .csv) | Each line is tied to what is in the books. Known payouts, repeating bills, suppliers, salaries, customer payments, bank charges, interest, GST and income tax, cash taken out are booked by themselves |
| Returns | Orders become "returned" or "undelivered", with the reason |
| GSTR-2B (Excel or JSON) | Your bills against what the suppliers reported |
| Stock report of the marketplace's warehouse | The differences, to take over or to claim |
| Orders | Added at once when every product is known |

What it cannot know waits under "To decide", one tap each, and it can remember the answer. The same file twice, or files that overlap, never count twice. Every file can be undone. If a whole payment file differs from the fee card in the same way, the card is wrong, not the marketplace: then only the odd ones out count as paid too little, and the ERP offers the real rates.

## Close the month (new in version 13)

Money → Close the month. A checklist that ticks itself (orders in, parcels opened, payment files, bank agrees, bills, repeating bills, salaries, cost prices, stock count, GSTR-2B) and the tax dates of the month to tick by hand. "Close the month" then locks sales, costs, bills, bank entries, stock and salaries up to its last day: a change with an old date is refused with a plain sentence. What still works on a closed month: payment files (real fees of old orders), notes, linking a bank line, returns that arrive now (they count now). If the profit of a closed month moves because of a payment file, the page shows by how much. The CEO can open a month again. The lock is in the page, not in the server: it stops mistakes, not somebody with the owner's login who really wants to.

"What you own and owe" works out bank, stock at cost, money from marketplaces and customers, equipment, supplier debts, salaries, GST and loans for today or the end of any month. It is an estimate from the entries, not a signed balance sheet.

"For your accountant" is one zip: books in Excel (every entry with debit and credit), the GST tables, and two XML files for TallyPrime (ledgers first, then entries). The XML follows the import format in Tally's help pages; it was never tried in a real Tally.

## Autopilot (new in version 13)

Settings → Autopilot. Each job has a switch: book bank lines that are sure, open cases, mark returns from files, watch for refunded parcels that never come back (on from the start); mark old parcels as delivered, prepare draft purchase orders for products that run low, give late orders and unopened parcels to somebody each morning, post the daily report in the chat (off until you switch them on). Jobs run every five minutes in the page of anybody whose role may do them, one page at a time (`src/67_auto.js`), so somebody has to have the ERP open. Records get fixed ids per day, so nothing is done twice. With practice data it stays off.

## Goals & budgets (new in version 13.1)

Money → Goals & budgets. A monthly sales goal for each brand and a budget for each kind of cost, with other numbers for single months (a festival month). "Fill the empty ones" starts from the average of the last three full months. The page compares with today: a brand is on plan when its net sales reach the goal times the part of the month that is over; within 15% below that is yellow, less is red. "At this pace" is what the month would end with. "Still to come" are repeating bills of this month that are not booked yet. Goals also show on Profit & loss, in the CEO report, on the brand itself and, from the 8th of a month, as a hint on Today. While no brand has a goal, the one number under Settings → Company counts.

## Fill a stock file (new in version 13.1)

Products → Listings → Fill a stock file. Take the stock or price file of any seller panel (Excel, CSV or tab-separated text), and the ERP writes the free stock into it: SKU column, stock column and price column are found by their names and can be changed. "Offer how much" and "Always keep back" hold some pieces for other channels. Stock in an Amazon or Flipkart warehouse (FBA, FBF), with a maker or in repair is not counted, because it cannot be sent from here; the same goes for the stock that is sent to a WooCommerce shop. Only the cells that change are written again; sheets, formats, drop-downs and unknown products stay exactly as they were. SKUs match on the ERP's SKU and on "SKU there" of each marketplace.

## Moving stock and the delivery challan (new in version 13.2)

Stock → By place → Move stock takes many products in one go. Each move gets a challan number (DC-0001, or the marketplace's shipment number if you type one) and offers a delivery challan: three copies with from, to, GSTIN, HSN, quantity and, if wanted, value. Work orders with a maker have the same paper for materials that go out for job work; address and GSTIN come from the supplier with the same name. Above ₹50,000 with GST (₹1 lakh when both places are in Tamil Nadu) it reminds of the e-way bill, which is made on the government's site. Between two different GST numbers a tax invoice is needed instead, and the paper says so.

## Files that come in by themselves, pictures and bills (own server only, new in version 13.1)

Settings → Connections & AI → Fetch by itself: WooCommerce shops, Razorpay, Shiprocket, a mailbox, and a secret address for other programs. What arrives is matched like a file somebody dropped into Auto-match. On an Android phone with the ERP installed on the home screen, "Share → Umbrella ERP" does the same with any file. Details and limits: [server.md](server.md).

A product can have a picture, taken with the phone or from its picture links; its sizes and colours share it, and packers see it next to the order. Bills, expenses, trademarks and people have "Attach" next to the link, for a photo or a PDF. Photos are made smaller first and stay on the server; they open only for people who are signed in.

## Brands on the public website (new in version 13)

Brands → a brand → On the website: switch, heading, lettering, three colours, story, link. The website asks the ERP's server for `/api/public/brands` and shows what is switched on; the umbrella animation grows a panel for each. Only name, line, story, colours, heading and link leave the server.

## New in version 12
- **Calculators** (Products → Calculators, also in the search box and under "+"): 22 of them. Pricing, profit, discount, margin and markup, combo, shop and dealer price, export price, GST, payout, parcel weight, import cost, making cost, cut to size, ads, break-even, returns, new customer (CAC and lifetime value), how much to buy, loan EMI, salary, percentage, units. They fill from a product, and the pricing one can save its prices to the product. Exchange rates are typed by the user, never guessed.
- **Minimum margin.** Set under Calculators → Price rules (starts at 15%, aim 30%, 5 of 100 parcels come back). A brand can have its own, and a product can have its own; the closest one wins.
  - Margin means what is left of the price without GST after the product, marketplace fees, packing and returns. Ads, rent and salaries still have to come out of it.
  - It warns in the product form, the Products list, the new page **Prices & margins**, the Today list, offers and direct orders. "Raise" works out the new price and shows it before saving.
  - "Never sell below" is a price staff may see. The ERP can work it out and keep it fresh when the cost changes, without showing the cost. Price rules can stop staff from saving a direct order below it.
- **Sizes, colours and other options.** "New product" asks "Does it come in sizes or colours?". Up to 3 options and 200 combinations at once, each with its own SKU, price, cost and stock. Lists fold them into one row; the product card shows all sizes, a stock grid, margins, shared details and marketplace status. Sizes can be added later, separate products can be joined into one, and one can be taken out again. Orders and purchase orders take all sizes on one short list. The kind of product picks the first option (a saree by colour, a kurta by size, a strap by width), its usual sizes and the starting GST and HSN; a rate changed by hand stays.
- **Import** reads a style code (or Shopify handle), Size, Colour, or Option 1 to 3 columns, and minimum margin. The product download has the same columns, so it can be brought back.
- **Fixed:** in version 11, number boxes in the price checker mixed up digits while typing (corrected the same night, version 1798141185-3330).

## Menu: 9 places, 61 pages
- **Home:** Today, Deadlines, CEO report, Daily report, Learn (16 lessons that point at the real buttons, and what is new)
- **Orders:** All orders, Orders map (states, countries, cities, channel by step), Pack & record, Returns & claims, Made to order (quotes, cut to size), Marketplace cases
- **Products:** Products, Listings, Prices & margins, Calculators, New launches
- **Stock:** Stock now, What to buy, Purchase orders, Suppliers, Supplier bills, Make & assemble, Stock count, Stock by place, Stock history
- **Brands:** Brands, Trademarks & renewals, Ads, Offers & deals
- **Customers:** Customers, Help desk, Reviews, Repeat buyers
- **Money:** Profit & loss, Sales list, Expenses, Repeating bills, Marketplace payouts, Auto-match, Bank & cash, GST & tax, Goals & budgets, Equipment, Close the month, Reports (24)
- **Team:** Chat, Tasks, People, Attendance, Leave, Payroll, Check in / out, Places
- **Settings:** Company, Marketplaces & fees, Connections & AI, Logins & roles, Approvals & bin, History, Autopilot, Backup & storage

First use: "Finish setting up" on Today. One tap adds the 15 brands. Practice data can be added and cleared from Settings → Backup & storage. Old links (#checkin, #packing, #oms from the website footer) still open the right page.

## Who sees what
- Two locks. What the person's device receives at all is the real one; the role inside the ERP decides pages and buttons.
- Cost prices, margins, bank, expenses, supplier bills, payouts and payment files reach only people whose role includes them. Inside Claude that is the sharing level Editor; on the own server it follows the role by itself.
- Managers do not see salaries unless switched on. On the own server they receive payroll as monthly totals only.
- Inside Claude a new person opens the page once and then waits for a role. On the own server the owner makes a login and sends a link.
- Chat is visible to everyone with a role at database level, direct messages included. Nothing secret belongs in chat.
- Inside Claude no passwords or keys are stored: orders and payments come in as the marketplaces' own files. On the own server the keys of the connections lie in the server's database only: no page can read them back, and the nightly copies leave them out.

## How the numbers are worked out
- An order stores facts only. Tax, fees, cost and profit are worked out fresh from dated rate cards, so correcting a rate corrects every report.
- **Sales** count on the day the parcel leaves, **returns** on the day they come back, and part of an order can come back.
- **Stock** has three numbers: on the shelf, promised to orders, free to sell. A count corrects the shelf number. Damaged goods are kept apart.
- **Cost** is a moving average of what was bought, on the day of the sale.
- **Fees:** the marketplace's payment file wins; until then the rate card is used and the figure is marked as an estimate.
- **Ads:** the higher of campaign spend and advertising bills, never both. Campaign spend is spread over its days.
- **Shared costs** go to brands by their share of net sales, so brand profits add up to the company's profit.
- **Salaries** enter profit once: from payslips when a month has them, otherwise from expenses.
- An EMI's principal is not a cost. Equipment wears down over its life. Lost, broken and missing stock is a cost.
- **Marketplaces owe you** is split into due, coming soon and still on the way, by each marketplace's payment days.
- **Lowest price** is exact: the first whole rupee that keeps the margin, with the jumps in fees and GST counted. Checked against trying every rupee.

## Rules used (checked on 24 and 25 Dec 2026; confirm with the accountant)
- GST: clothes and footwear 5% up to ₹2,500 a piece or pair before GST, 18% above. Jewellery 3%. Watches, straps and most bags 18%. Exports 0% with an LUT. A set sold as one thing takes the highest rate inside it.
- Marketplaces hold GST TCS 0.5% and income-tax TDS 0.1%.
- Imports: customs duty on goods + freight + insurance, a 10% surcharge on the duty, then IGST on all of it. The duty rate depends on the HSN code and is typed by the user.
- Courier size weight: length × width × height ÷ 5000 (some air couriers 4000), billed in steps of 500 g.
- PF: wage ceiling ₹25,000 from 17 Sep 2026. ESI: up to ₹21,000. PF/ESI wages are at least half of gross pay (Labour Codes).
- Tamil Nadu professional tax: Greater Chennai half-yearly slabs; other towns set their own.
- PF, ESI and professional tax are all switched off until turned on under Payroll → Rules.
- Fees: Amazon and Flipkart 0% below ₹1,000 in most categories, Meesho 0%. Myntra, Ajio and others do not publish rates, so theirs are examples. **Every fee card needs a check against the seller panel**, because every margin and lowest price depends on it.

## Files
- Reads: Amazon settlement (flat file V2) and date-range reports, Flipkart and Meesho payment files, order files from Amazon, Flipkart, Meesho and Shopify, product lists and Shopify product exports, plus lists of stock, customers and expenses, and bank statements (.csv, .xlsx or pasted rows). Loading the same file twice does not double anything, and a payment file can be undone.
- Makes: tax invoices, credit notes, quotes, packing slips, pick lists, labels, purchase orders, payslips, letters and reports as A4 PDF; every table as Excel; a GST workbook for the accountant; a PF (ECR) file.
- Backup: one file with everything, from Settings → Backup & storage. It holds salaries and bank details, so keep it private.

## Packing videos
On the own server: hold the label in front of the camera and filming starts by itself; the video is kept on the server. Inside Claude the live camera is blocked, so "Film it" opens the phone's camera and the video goes to Google Drive (over 16 MB it is made smaller first). Claude can check pictures from the video against the order.

Android reads barcodes itself. iPhones and computers use the ZXing library, whose Code 128 reader fails when anything dark lies left of the label; `zxFix` in `72_pack.js` repairs that.

## For whoever changes it next
- The page is one HTML file made of 47 source files. New in 13: `13_match.js` and `63_match.js` (Auto-match), `65_close.js` (closing the month, own and owe, Tally), `67_auto.js` (Autopilot), `61_goals.js`, `57_fill.js` (stock files), `56_transfer.js` (moves and challan); for the own server `77_media.js` (pictures), `79_inbox.js` (connections), `79_push.js` (phone messages), with `erp_connect.py`, `erp_push.py` and `sw.js` on the server. New in 12.1: `78_server.js` and `93_server_events.js`, used only on the own server (`HOSTED`). Split it again at the `/* @file NAME */` marks inside the script. New in version 12: `11_calc.js` (the sums), `55_calc.js` (calculators), `55_prices.js` (prices page), `92_prices_events.js` (their buttons); `54_products.js` holds the sizes and colours.
- A size or colour is an ordinary product row. `groupId`, `groupName` and `groupSku` tie them together; `opts` is `{Size:'M', Colour:'Black'}`, `optNames` their order, `variant` the text "M / Black". `minMargin`, `minPrice` and `minAuto` sit on the product; `minMargin` also on the brand; the company's rules are in `settings/pricing`.
- Records are packed many to a document: `open/v1/<kind>/<pack>` and `locked/v1/<kind>/<pack>`, as `{_s:1, p, rows:{id:{…}}}`. Edits send only the changed fields; a deleted row becomes null. Settings, members and history are plain documents. Limits: 25,000 documents, 100 MB.
- Inside Claude the database rules live with the page: send all 12 stored rules again when declaring capabilities, or the change is refused.
- The page is stored as a complete document with its own head. If a save reports that a base style was added around it, remove that style and save again.
- A focused box is never taken off the page while it redraws (`graft` in `40_shell.js`), so any new input on a page needs its own fixed id.
- `KIND_OPT` (`54_products.js`) and `KIND_TAX` (`05_const.js`) hold the first option and the starting GST for each kind of product; a brand's line is used when no kind is chosen.
- Tests: 304 hand-worked sums, browser suites for every page and form on computer and phone, every calculator typed key by key, whole flows from purchase to claim, files in and out, roles, PDFs, widths from 320 px, and labels as a camera sees them. For the server: logins and rights, news, uploads, copies, pulling the plug while writing, several people at once, breaks in the line, a new version while somebody types, packing with a label in front of a camera, connections against small fakes of WooCommerce, Razorpay, Shiprocket and a mail server, order tracking, and phone messages against a fake push service. With 20,000 orders every page opened in under 0.35 s.

## Not checked
- Real accounts at WooCommerce, Razorpay and Shiprocket, a real mailbox, a real Tally, and messages on a real phone.
- Real marketplace and bank files (the test files were made from the published layouts), a real phone camera or barcode gun, a real upload to Google Drive, a real Claude key, and Safari.
