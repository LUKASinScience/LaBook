# Share Inventory on the LAN

Two LaBook installs on the same network can share one **Inventory** and one
list of **Stock solutions**. One install is the **host**; the others are
**clients**.

Only Inventory and Stock solutions are shared. Experiments, entries and
everything else stay on each machine.

## Host

1. In the sidebar, open **Shared Inventory** and click **Host this lab's**.
2. LaBook shows an address (`http://<your LAN IP>:8080`) and a token.
3. Give both to your labmates.

Click **Stop hosting** to turn sharing off; the token is deleted. Hosting again
creates a new token.

## Client

1. In **Shared Inventory**, click **Connect to a host**.
2. Enter the host's address and token, then click **Connect**.
3. LaBook tests the connection first. It reports if the host cannot be reached
   or rejects the token.

While connected, your Inventory and Stock solutions tabs read and write the
host's data instead of your own. Click **Disconnect** to go back to your own
data. If the host is offline, those tabs return a "host unreachable" or
"timed out" error.

## Good to know

- A client does not copy the host's data; it forwards each request to the host.
- Connecting as a client turns off hosting on that install, and the reverse.
- The token only opens the Inventory and Stock paths of the host. See
  [Local vs LAN Mode](../explanation/local-vs-lan.md).
- The connection is plain HTTP, and the client does not verify certificates.
  Use it only on a network you trust.
- Shared inventory is new: it has mostly been tried on a single computer. Keep a backup before you rely on it.
