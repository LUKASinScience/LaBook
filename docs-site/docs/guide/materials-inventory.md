# Materials & Inventory

![Materials tab](../assets/screenshots/materials.png)

## Inventory

A shared, lab-wide inventory (`lab.db`) — every user sees the same stock.
**+ Add item** creates an entry (name, vendor, catalog number, quantity,
unit, notes); click any row to edit or delete it. **Import .csv/.xlsx**
bulk-loads items from a spreadsheet with columns `name`, `vendor`,
`cat_number`, `quantity`, `unit` — matching existing items by catalog
number (falling back to name) and updating them, or creating new ones.
**Export .csv** downloads the full inventory, handy for bulk-editing in a
spreadsheet and re-importing, or just backing it up.

## Barcode scanning

On any device with a camera (a laptop webcam works too, but a phone is
where this really shines), **Scan** opens a full-screen camera view and
reads the barcode straight off a reagent bottle or box — a huge speed-up
for stocktaking versus typing everything by hand. On a desktop without a
camera, the button simply doesn't appear — if you have a USB handheld
barcode scanner instead, it works too, without any extra setup: those
emulate a keyboard, so scanning just "types" the code into the same
Barcode field you'd type into manually.

!!! tip "Scanning from your phone"

    This is where a phone genuinely beats a laptop for stocktaking — see
    [Mobile access, same WiFi](../installation.md#mobile-access-same-wifi)
    to connect one, or scan the [QR code in the sidebar](../installation.md#quick-connect-with-the-sidebar-qr-code)
    for a one-tap connection instead of typing an address.

![Inventory tour: materials, order list, stocks, samples, devices](../assets/tours/inventory.gif)

The camera view is full-screen with a guide frame that's purely visual —
it doesn't crop what actually gets scanned, so you don't need to zoom in
or hold the phone uncomfortably close to focus. Detection runs
automatically in the background; if a barcode is faint, at an odd angle,
or the automatic scan just isn't catching it, hit **Capture** to decode
the current frame directly — a reliable manual fallback that doesn't
interrupt the automatic scan running alongside it.

Most major reagent vendors (Thermo Fisher, Cytiva, Promega, Cell Signaling,
Sigma-Aldrich, Bio-Rad, ...) print **GS1-128** barcodes, which encode the
catalog number (GTIN), lot number, and expiry directly in the barcode
itself — no external product database needed. Plain consumer-style
barcodes (EAN/UPC) work too. LaBook reads the GTIN (the part that's stable
across different bottles/lots of the same product) and matches it against
your inventory:

- **Known barcode** → opens the item pre-filled, ready to bump the quantity
- **New barcode** → LaBook first looks in your inventory (also by catalog
  number), then asks two public databases for the product name and brand
  (UPCitemdb and Open Food Facts; only the barcode number is sent). A hit
  opens the item pre-filled and says where the name came from. No hit opens
  a blank item with the barcode filled in; name it once and every future scan
  of that product recognizes it.

There's no universal barcode-to-product-name database for lab reagents:
Thermo, Sigma, NEB and similar items are usually **not** in the public
databases, so expect the blank form for them. LaBook builds up its own
product/barcode mapping as you scan, seeded by whatever you already have in
Inventory.

## Stocks

**Materials → Stocks** lists the buffers and working solutions you prepared.
**+ Add stock** records a name (required), concentration, solvent or buffer
base, volume, storage location, prepared and expiry dates, owner and notes. Set
the visibility to share a stock with the lab or keep it private. Stocks are
stored in the shared lab database, so [Shared Inventory](../how-to/lab-share.md)
can show them on other computers.

## Order List

Aggregates every protocol's [Materials list](protocols.md#materials) across
all experiments in the project, cross-checks each item against Inventory,
and flags anything missing or out of stock. Missing items also surface on
the project [Dashboard](computational-work.md#dashboard).

**Export .xlsx** downloads the list in the same format as
`LaBook_Inventory.xlsx`, ready to send to a vendor or a lab manager.
