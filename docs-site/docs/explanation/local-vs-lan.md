# Local vs LAN Mode

LaBook runs on your computer. By default it is only usable from that computer.

## Local (default)

The backend listens on all network interfaces, but a built-in check answers
every request from another machine with "Not Found". Only requests from the
same computer are served.

## What opens up on the LAN

Exactly two things can reach LaBook from another device, and each is off until
you switch it on:

| Feature | What it allows | How access is checked |
|---------|----------------|-----------------------|
| [Phone scanning](../how-to/phone-scan.md) | Your paired phone gets the full app, like the desktop | A private pairing key, in the QR link and then in a cookie |
| [Shared Inventory](../how-to/lab-share.md) | A labmate's LaBook reads and writes your Inventory and Stock solutions only | A token sent with every request |

A request to the shared paths with a wrong token gets "Invalid or missing lab
share token". If you are not hosting, those paths look missing.

## Client role

A LaBook connected to a host sends its own inventory requests to the host and
does not use its local inventory until you disconnect.

## Notes

- Beyond the key or token, phone and sharing traffic is not protected against
  others on the same network. Use trusted networks.
- Phone scanning over HTTPS uses a self-signed certificate.
