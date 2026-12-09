# Network interruption testing

The staff queue source shows no blind automatic replay: reconnect/manual sync looks up the operation result first. The client connection badge performs a backend `/health` request rather than relying only on `navigator.onLine`, though its displayed states are local to the staff command home. The service worker bypasses API paths.

Unit tests cover pure queue ownership/retention rules. No authenticated API, PostgreSQL, independent browser contexts, or network-fault proxy was available for lost-response, reconnect, booking, check-in, checkout, key-custody, account-switch, or concurrent operation testing. Those cases are **BLOCKED/NOT VERIFIED**, not passed.
