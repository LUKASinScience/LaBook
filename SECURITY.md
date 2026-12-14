# Security

LaBook is a local application: it runs a small server on your own computer and is meant for one person on a computer they do not share.

## Reporting a vulnerability

Please report problems privately, not in a public issue: on GitHub open the **Security** tab of this repository and choose **Report a vulnerability**. Include the version, what you did, and what happened. You will get an answer as soon as possible; this is a small project maintained by one person, so please allow a few days.

## What to expect from LaBook

- The PIN is a convenience lock for the login screen. It does not encrypt data, and the local server does not check it (see [Privacy](docs-site/docs/explanation/privacy.md)).
- Phone scanning and Shared Inventory open the app to your local network on purpose. Turn them on only on a network you trust; Shared Inventory traffic is not encrypted.
- Only the latest release gets fixes.
