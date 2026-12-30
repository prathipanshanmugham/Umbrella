# Umbrella Fashion ERP: how version 12 works (30 Dec 2026)

The same page runs in two places: inside Claude, and on the company's own server ([server.md](server.md)). Version 11 (24 Dec) was a full rebuild: new calculations, new storage, new menu. Version 12 adds calculators, a minimum margin and proper sizes and colours.

## New in version 12
- **Calculators** (Products → Calculators, also in the search box and under "+"): 22 of them. Pricing, profit, discount, margin and markup, combo, shop and dealer price, export price, GST, payout, parcel weight, import cost, making cost, cut to size, ads, break-even, returns, new customer (CAC and lifetime value), how much to buy, loan EMI, salary, percentage, units. They fill from a product, and the pricing one can save its prices to the product. Exchange rates are typed by the user, never guessed.
- **Minimum margin.** Set under Calculators → Price rules (starts at 15%, aim 30%, 5 of 100 parcels come back). A brand can have its own, and a product can have its own; the closest one wins.
  - Margin means what is left of the price without GST after the product, marketplace fees, packing and returns. Ads, rent and salaries still have to come out of it.
  - It warns in the product form, the Products list, the new page **Prices & margins**, the Today list, offers and direct orders. "Raise" works out the new price and shows it before saving.
  - "Never sell below" is a price staff may see. The ERP can work it out and keep it fresh when the cost changes, without showing the cost. Price rules can stop staff from saving a direct order below it.
- **Sizes, colours and other options.** "New product" asks "Does it come in sizes or colours?". Up to 3 options and 200 combinations at once, each with its own SKU, price, cost and stock. Lists fold them into one row; the product card shows all sizes, a stock grid, margins, shared details and marketplace status. Sizes can be added later, separate products can be joined into one, and one can be taken out again. Orders and purchase orders take all sizes on one short list. The kind of product picks the first option (a saree by colour, a kurta by size, a strap by width), its usual sizes and the starting GST and HSN; a rate changed by hand stays.
- **Import** reads a style code (or Shopify handle), Size, Colour, or Option 1 to 3 columns, and minimum margin. The product download has the same columns, so it can be brought back.
- **Fixed:** in version 11, number boxes in the price checker mixed up digits while typing (corrected the same night, version 1798141185-3330).

## Menu: 9 places, 58 pages
- **Home:** Today, Deadlines, CEO report, Daily report, Learn (15 lessons that point at the real buttons)
- **Orders:** All orders, Orders map (states, countries, cities, channel by step), Pack & record, Returns & claims, Made to order (quotes, cut to size), Marketplace cases
- **Products:** Products, Listings, Prices & margins, Calculators, New launches
- **Stock:** Stock now, What to buy, Purchase orders, Suppliers, Supplier bills, Make & assemble, Stock count, Stock by place, Stock history
- **Brands:** Brands, Trademarks & renewals, Ads, Offers & deals
- **Customers:** Customers, Help desk, Reviews, Repeat buyers
- **Money:** Profit & loss, Sales list, Expenses, Repeating bills, Marketplace payouts, Match a payment file, Bank & cash, GST & tax, Equipment, Reports (24)
- **Team:** Chat, Tasks, People, Attendance, Leave, Payroll, Check in / out, Places
- **Settings:** Company, Marketplaces & fees, Connections & AI, Logins & roles, Approvals & bin, History, Backup & storage

First use: "Finish setting up" on Today. One tap adds the 15 brands. Practice data can be added and cleared from Settings → Backup & storage. Old links (#checkin, #packing, #oms from the website footer) still open the right page.

## Who sees what
- Two locks. What the person's device receives at all is the real one; the role inside the ERP decides pages and buttons.
- Cost prices, margins, bank, expenses, supplier bills, payouts and payment files reach only people whose role includes them. Inside Claude that is the sharing level Editor; on the own server it follows the role by itself.
- Managers do not see salaries unless switched on. On the own server they receive payroll as monthly totals only.
- Inside Claude a new person opens the page once and then waits for a role. On the own server the owner makes a login and sends a link.
- Chat is visible to everyone with a role at database level, direct messages included. Nothing secret belongs in chat.
- No marketplace passwords or API keys are stored. Orders and payments come in as the marketplaces' own files.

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
- The page is one HTML file made of 37 source files. New in 12.1: `78_server.js` and `93_server_events.js`, used only on the own server (`HOSTED`). Split it again at the `/* @file NAME */` marks inside the script. New in version 12: `11_calc.js` (the sums), `55_calc.js` (calculators), `55_prices.js` (prices page), `92_prices_events.js` (their buttons); `54_products.js` holds the sizes and colours.
- A size or colour is an ordinary product row. `groupId`, `groupName` and `groupSku` tie them together; `opts` is `{Size:'M', Colour:'Black'}`, `optNames` their order, `variant` the text "M / Black". `minMargin`, `minPrice` and `minAuto` sit on the product; `minMargin` also on the brand; the company's rules are in `settings/pricing`.
- Records are packed many to a document: `open/v1/<kind>/<pack>` and `locked/v1/<kind>/<pack>`, as `{_s:1, p, rows:{id:{…}}}`. Edits send only the changed fields; a deleted row becomes null. Settings, members and history are plain documents. Limits: 25,000 documents, 100 MB.
- Inside Claude the database rules live with the page: send all 12 stored rules again when declaring capabilities, or the change is refused.
- The page is stored as a complete document with its own head. If a save reports that a base style was added around it, remove that style and save again.
- A focused box is never taken off the page while it redraws (`graft` in `40_shell.js`), so any new input on a page needs its own fixed id.
- `KIND_OPT` (`54_products.js`) and `KIND_TAX` (`05_const.js`) hold the first option and the starting GST for each kind of product; a brand's line is used when no kind is chosen.
- Tests: 304 hand-worked sums, browser suites for every page and form on computer and phone, every calculator typed key by key, whole flows from purchase to claim, files in and out, roles, PDFs, widths from 320 px, and labels as a camera sees them. For the server: logins and rights, news, uploads, copies, pulling the plug while writing, several people at once, breaks in the line, a new version while somebody types, and packing with a label in front of a camera. With 20,000 orders every page opened in under 0.35 s.

## Not checked
- Real marketplace files (the test files were made from the published layouts), a real phone camera or barcode gun, a real upload to Google Drive, a real Claude key, and Safari.
