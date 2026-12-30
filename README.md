# Umbrella Fashion ERP

The back office of Umbrella Fashion Company: orders, packing with video proof, products, stock, brands, customers, money and team, for 15 brands across marketplaces and direct sales. Version 13.2, December 2026.

This is the program only. Orders, prices, salaries and passwords are never in here: they stay in the database on the server.

It lives on the branch `erp`, and the server takes its updates from there. The branch `main` holds the public website, and a copy of this program in its folder `erp`, renewed with every version.

## Put it on your server

You need an Ubuntu server with nginx, certbot, git and Python 3.8 or newer. Other websites can run on it too; the installer never changes them.

1. Where your domain is managed, add a DNS record: type `A`, name `erp`, value the address of the server.
2. On the server, as root:
   ```bash
   git clone -b erp https://github.com/prathipanshanmugham/Umbrella.git /opt/umbrella-erp
   bash /opt/umbrella-erp/server/install.sh
   ```
3. Open the link it prints at the end and make your own login.

Afterwards the server knows the command `umbrella-erp`: `status`, `update`, `reset` (forgotten password), `backup`, `restore`, `logs`. Everything about it is in [docs/server.md](docs/server.md).

## What is where

| Folder | What it holds |
|---|---|
| `server/` | The server: logins, records, live updates, videos, nightly copies, the installer. Plain Python, no packages |
| `dist/index.html` | The finished page that the server delivers |
| `src/`, `page/` | The source of that page: the program in small files joined in order of their names, the look and the frame |
| `docs/` | [How the ERP works](docs/how-it-works.md), [the server](docs/server.md), [tax and fee rules](docs/tax-and-fee-rules.md) |
| `tests/` | The automatic checks |

## Changing it

1. Edit files in `src/`, `page/` or `server/`. Never edit `dist/index.html` by hand.
2. Check and build (needs Node and Python 3):
   ```bash
   ./check.sh && python3 build.py
   ```
3. Run the checks. The first two are quick; the last one also opens every page in a browser and takes about 12 minutes.
   ```bash
   node tests/core_cases.js
   pip install -r tests/requirements.txt && playwright install chromium && npm install --prefix tests
   python3 tests/s1_api.py
   tests/all.sh
   ```
   The tests with videos need `ffmpeg`.
4. Commit and push to the branch `erp`, not to the copy in `main`. On the server run `umbrella-erp update`. Open pages load the new version by themselves, with the half-typed form still in place.

The same page also runs inside Claude, where Claude looks after signing in, storage and AI. `src/78_server.js` holds the parts that exist only on the own server.
