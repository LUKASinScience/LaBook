# Scan with Your Phone

Pair your phone with LaBook to capture photos, voice notes and text at the
bench, and to scan barcodes.

![Phone tour: QR code, barcode scanner, protocol at the bench, notebook, inbox](../assets/tours/phone.gif)

## Turn it on

1. In the sidebar, click **Turn on phone scanning**.
2. A QR code appears. If you run LaBook with `start.sh`, restart it when the
   message tells you to.
3. Scan the QR code with your phone, on the **same Wi-Fi**.

The link in the QR code contains a private key. Do not share the QR code.
Turning phone scanning off and on again creates a new key.

Phone cameras need HTTPS, so the phone link uses a self-signed certificate.
Your phone browser may show a certificate warning.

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
