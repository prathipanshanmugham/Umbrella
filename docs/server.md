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

## Questions from the website

The contact form of the public website may send to `/api/public/enquiry`. Each message becomes a question under Customers → Help desk. Only the websites listed as `ERP_SITES` may do this from a browser, at most five messages an hour from one place.

## For whoever changes it

- `server/server.py` answers requests; `erp_store.py` holds records, versions and the rules of who may read and write; `erp_accounts.py` logins and what a role reaches; `erp_files.py` videos; `erp_extras.py` nightly copies, website questions, Claude.
- A browser opens only six connections to one address, so three tabs of the ERP listen for news and any further ones ask every few seconds.
- `server/bridge.js` offers the page the same interface that Claude offers (`window.claude`: `db`, `user`, `downloads`, `sample`) plus `claude.hosted` for the server's own functions. The page itself is one build for both places.
- Every write gets the next version number. A page asks for "everything since number n" after a break. Small changes travel inside the news; big ones are fetched.
- The page runs under a strict Content-Security-Policy: scripts only from the server itself. Libraries (barcodes, PDF) are in `server/lib`.
- Settings in the environment: `ERP_PORT`, `ERP_DATA`, `ERP_ORIGIN`, `ERP_SITES`, `ERP_MIN_FREE_GB`, `ERP_VIDEO_MAX_MB`.
