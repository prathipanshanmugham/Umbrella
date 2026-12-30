# Umbrella Fashion Company

Two things live here:

| Where | What | How the server gets a new version |
|---|---|---|
| this folder | The public website, https://www.umbrellafashioncompany.com | `bash /root/Umbrella/deploy.sh` |
| [`erp`](erp) | The ERP, https://erp.umbrellafashioncompany.com | `umbrella-erp update` |

The folder `erp` is a copy of the branch `erp`. Changes to the ERP are made on that branch, because the server takes its updates from there; `main` follows with every version. The two are installed and updated separately, so a change to one never touches the other.

## The website

15 brands under one umbrella, where to buy them, order tracking, an enquiry form, and the employee login in the footer.

The page is one file, `index.html`. `share.png` is the picture shown when someone shares the link, and `icon.png` is the small icon in the browser tab. There is nothing to build.

## Changing it

The contact details and links are together near the top of the script, under `CONFIG`:

| Setting | What it does |
|---|---|
| `email`, `careersEmail`, `phone`, `whatsapp` | Shown under Contact. The WhatsApp and email buttons on the enquiry form appear once these are filled in. Write the WhatsApp number as digits with the country code, for example `919876543210`. |
| `instagram`, `linkedin` | Full links, shown under Contact |
| `marketplaces` | The stores under Where to buy |
| `erp` | Where Employee login goes |

Each brand is one line in `BRANDS`. Put the address of its own store in `url`; until then its buttons open an Amazon search for the brand name.

## Putting a change online

The website is live at https://www.umbrellafashioncompany.com. After a push to `main`, run this on the server as root:

```bash
bash /root/Umbrella/deploy.sh
```

It fetches the newest version and copies the three public files to `/var/www/umbrella`.
