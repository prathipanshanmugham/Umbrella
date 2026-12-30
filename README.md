# Umbrella Fashion website

The public website of Umbrella Fashion Company: 15 brands under one umbrella, where to buy them, an enquiry form, and the employee login in the footer.

Everything is in one file, `index.html`. There is nothing to build or install: put it on any web host and it works.

## Changing it

The contact details and links are together near the top of the script, under `CONFIG`:

| Setting | What it does |
|---|---|
| `email`, `careersEmail`, `phone`, `whatsapp` | Shown under Contact. The WhatsApp and email buttons on the enquiry form appear once these are filled in. Write the WhatsApp number as digits with the country code, for example `919876543210`. |
| `instagram`, `linkedin` | Full links, shown under Contact |
| `marketplaces` | The stores under Where to buy |
| `erp` | Where Employee login goes |

Each brand is one line in `BRANDS`. Put the address of its own store in `url`; until then its buttons open an Amazon search for the brand name.

## Putting it online

The website sits at the top of this repository, so a host such as Hostinger can take it straight from the `main` branch. After that, every push to `main` can update the site.
