# The ERP on your own server

## What the installer does

`bash /opt/umbrella-erp/server/install.sh` can be run again at any time; it repairs what is missing. It stops with a plain sentence when something is not ready, for example when the DNS record does not exist yet.

| Thing | Where |
|---|---|
| The program | `/opt/umbrella-erp` (a clone of this branch) |
| Records, videos, copies | `/var/lib/umbrella-erp` (only the system user `umbrella-erp` can read it) |
| Settings of the server | `/etc/umbrella-erp.env` |
| The service | `umbrella-erp`, on `127.0.0.1` only, restarts by itself |
| The address | its own nginx file `umbrella-erp` and its own certificate, which renews itself |

Other websites on the server are not touched. If nginx does not accept the new file, it is taken out again. `install.sh --undo` switches the ERP off and keeps the records.

## Every day

| Command | What it does |
|---|---|
| `umbrella-erp status` | Address, logins, records, videos, free space, last copy |
| `umbrella-erp update` | Copies the database, fetches the newest version and starts it. If that does not start, the old version runs again |
| `umbrella-erp reset` | A link to choose a new password. `reset NAME` for somebody else |
| `umbrella-erp backup` | A copy now. One is made every night anyway, and 30 are kept |
| `umbrella-erp restore FILE` | Puts a copy back. Without a file it lists them |
| `umbrella-erp logs` | The last messages of the service |

## If this repository is private

The server then needs its own key, which may only read. Once, as root:

```bash
ssh-keygen -t ed25519 -N "" -f /root/.ssh/umbrella_git -C umbrella-server && cat /root/.ssh/umbrella_git.pub
```

Put the line it prints into GitHub: the repository → Settings → Deploy keys → Add deploy key, without "write access". Then:

```bash
K="ssh -i /root/.ssh/umbrella_git -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new"
GIT_SSH_COMMAND="$K" git clone -b erp git@github.com:prathipanshanmugham/Umbrella.git /opt/umbrella-erp
git -C /opt/umbrella-erp config core.sshCommand "$K"
```

A folder that was cloned while the repository was still public only needs the new address: `git -C FOLDER remote set-url origin git@github.com:prathipanshanmugham/Umbrella.git`, and the same `config` line.

## People

- The owner makes logins under Settings → Logins & roles: name, phone number or email, role. The ERP gives a link to send. It works once, for 7 days, and the person chooses a password.
- A role decides what the server sends. Money, cost prices and bank records go only to roles that include them. Somebody without the right to see salaries gets payslips as monthly totals, never single ones.
- "Switched off" closes the ERP of that person at once, on every device. A changed role takes effect at once; the page loads again by itself.
- Six wrong passwords from one place, and that place waits. Passwords are stored as scrypt hashes, sign-ins and one-time links only as fingerprints.

## Records

- One SQLite file. Every change is written to disk before the page hears "saved".
- Two people can change the same order at the same time; only the changed fields are sent. Everybody with the page open sees changes within a second.
- Without a connection the page says so and stays usable for reading; what is being saved is tried again when the line is back.
- **Coming from the ERP inside Claude:** press "Back up now" there, then Settings → Backup & storage → "Bring one back" here. Everything is given to your new login.
- Keep your own copy as well, once a month (Settings → Backup & storage). The nightly copies are on the same server, so they do not help if the server itself is lost. Videos are in neither.

## Packing videos

- "Scan & pack" opens the camera. When it reads the barcode of an order, filming starts by itself. Scan the same label again with a scanner gun, or press "Finish filming", to stop.
- Videos go to the server in small pieces, so a bad line only repeats one piece. They are kept for 90 days (Settings → Connections & AI). Videos marked "Keep" and those of open claims stay longer.
- When less than 4 GB is free on the disk, new videos are refused and can be saved on the phone instead. Change `ERP_MIN_FREE_GB` in `/etc/umbrella-erp.env` if needed.

## Claude

Off until the owner adds an API key under Settings → Connections & AI. The key stays in a file on the server and cannot be read in the ERP again. There is a daily limit, and three strengths with different prices.

## Connections

Settings → Connections & AI → Fetch by itself. Only the owner and people who manage logins can add or change one.

| Connection | What it fetches | Looks every | What it needs |
|---|---|---|---|
| WooCommerce shop | New and changed orders of one brand's website. With a Read/Write key and the tick "send my free stock" it also writes stock back | 10 minutes | Address of the shop (https), consumer key and secret |
| Razorpay | Every payment inside each settlement, with fee and tax | 6 hours | Key id and secret, live mode |
| Shiprocket | Status of parcels that are on the way | 2 hours | Email and password of an API user made for this |
| Mailbox | Excel, CSV and zip files attached to mails. Mails are only read, never changed or deleted | 15 minutes | IMAP server, address, app password |
| Address for other programs | Whatever is sent there with POST, up to 16 MB | at once | Nothing: the ERP makes a secret address |

- The server only fetches. What it gets lies in an inbox until somebody who may see Auto-match has the ERP open; that page matches it like a dropped file. Nothing is booked twice: the same order, settlement line or bank line is recognised.
- Keys and passwords stay in the database on the server. No page, log or nightly copy contains them, so after `umbrella-erp restore` they have to be typed again.
- A connection that fails tries again later and later (up to some hours) and shows the reason on the page.
- It connects to public https addresses only, follows no redirects, and refuses addresses inside your own network.
- Microsoft 365 mailboxes do not accept this kind of login. Let such a mailbox forward the reports to a Gmail address with an app password.
- These were tested against small copies of each service, not yet against a real account.

## Messages on the phone

My profile (the round letter at the bottom left) → Messages on this device, or "Switch on" above the chats. Everybody sets it for each of their own devices, and chooses: messages and tasks for me, every message in the chats, new orders, questions from the website, a line at 9 in the morning with what is waiting. "Do not show the words" is for a phone that others can see.

- Works in Chrome, Edge and Firefox on Android and computers. On an iPhone the ERP must be on the home screen first (Safari → Share → Add to Home Screen).
- The push itself is empty. It wakes the phone, and the phone asks this server, with its own login, what is new. Google, Apple and Mozilla see no names and no text.
- New orders, chats and website questions wait between 10 at night and 7 in the morning. Messages to you do not.
- It stops by itself when somebody signs out, is paused or loses the login.
- The server must be able to reach `fcm.googleapis.com`, `push.services.mozilla.com` and `push.apple.com` (it can, unless a firewall blocks outgoing traffic).
- Tested with a fake push service and a real browser window, not yet with a real phone.

## Pictures and papers

Photos of products and bills go to the same folder as the packing videos (`files/`), but they are kept for good and are not deleted after some days. A photo is made smaller on the phone first (about 200 KB). Only signed-in people can open them.

## Questions from the website

The contact form of the public website may send to `/api/public/enquiry`. Each message becomes a question under Customers → Help desk. Only the websites listed as `ERP_SITES` may do this from a browser, at most five messages an hour from one place.

## Where is my order?

Settings → Connections & AI → Your website → "Buyers can follow their order". It is off until you switch it on. Then the website shows "Track your order", and the WhatsApp message of an order carries the link. A buyer types the order number and the phone number of the order, and sees: received, packed, on its way, delivered, with dates, courier, tracking number, what the courier says, and the names of the items. No name, address or price leaves the server. A wrong number and a wrong phone give the same answer, and guessing stops after a few tries. Only orders with a phone number can be found, so marketplace orders usually cannot.

## For whoever changes it

- `server/server.py` answers requests; `erp_store.py` holds records, versions and the rules of who may read and write; `erp_accounts.py` logins and what a role reaches; `erp_files.py` videos; `erp_extras.py` nightly copies, website questions, Claude.
- A browser opens only six connections to one address, so three tabs of the ERP listen for news and any further ones ask every few seconds.
- `server/bridge.js` offers the page the same interface that Claude offers (`window.claude`: `db`, `user`, `downloads`, `sample`) plus `claude.hosted` for the server's own functions. The page itself is one build for both places.
- Every write gets the next version number. A page asks for "everything since number n" after a break. Small changes travel inside the news; big ones are fetched.
- The page runs under a strict Content-Security-Policy: scripts only from the server itself. Libraries (barcodes, PDF) are in `server/lib`.
- Settings in the environment: `ERP_PORT`, `ERP_DATA`, `ERP_ORIGIN`, `ERP_SITES`, `ERP_MIN_FREE_GB`, `ERP_VIDEO_MAX_MB`.
