# Scan with Your Phone

Pair your phone with LaBook to capture photos, voice notes and text at the
bench, and to scan barcodes.

![Phone tour: QR code, barcode scanner, protocol at the bench, notebook, inbox](../assets/tours/phone.gif)

On a small screen LaBook shows only what you need at the bench: a start page
with five tiles (Timestamps & Logs, Inbox, Protocols, Purification,
Materials with the barcode scanner). Everything else stays on the computer.
**‹ Home** takes you back to the tiles. The first-start tour is not shown on
the phone.

<img src="../assets/screenshots/phone-home.png" alt="LaBook start page on a phone: five tiles" width="260" />

## Turn it on

1. In the sidebar, click **Turn on phone scanning**.
2. A QR code appears. If you run LaBook with `start.sh`, restart it when the
   message tells you to.
3. Scan the QR code with your phone, on the **same Wi-Fi**.

The link in the QR code contains a private key. Do not share the QR code.
Turning phone scanning off and on again creates a new key.

Phone cameras need HTTPS, so the phone link uses a self-signed certificate.
Your phone browser may show a certificate warning.

### Two ways to connect

- **Default**: the phone opens the page through LaBook's development server
  (`https://<ip>:5174`). It needs no firewall change. While phone scanning is
  on, anyone on the same Wi-Fi can reach LaBook, so use it only on a network
  you trust and turn it off afterwards.
- **Secure mode** (tick the box under the phone button, then restart): the
  phone talks only to LaBook's own server (HTTPS, port 8443) with the key from
  the QR code. On macOS, allow incoming connections for Python in the
  firewall, otherwise the phone cannot connect. Starting takes a little longer.

If the QR code does not work while a VPN is on, check that the address in the
link is your Wi-Fi address; LaBook picks the Wi-Fi address on macOS.

## Capture to the Inbox

On the phone, open **Inbox** and save a text note, a photo or a voice
recording (the microphone needs HTTPS). Only images and audio are accepted, up
to 25 MB per file.

On the computer, assign an inbox item to an experiment of the same project.
Text is appended to the experiment's notes; photos and audio become
attachments. Signed-off experiments cannot receive items.

## Scan barcodes

In **Materials**, the barcode button next to the barcode field uses the
device camera to fill the field in.
