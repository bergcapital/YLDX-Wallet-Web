# Web 0.6.0 — connected eSIM catalogue

This source release connects the existing eSIM screen to a separately configured
private eSIM Access retail catalogue. It keeps wallet keys, commercial accounts,
payments and service fulfilment outside the public web image. Deployment and
actual supplier acceptance are separate evidence, not established by this file.

The launch destinations are AE, CN, DE, ES, FR, GB, IT, JP, TR and US. This is a
destination catalogue, not the customer's residence or a jurisdiction-eligibility
decision. Selecting a country sends no supplier request. **Load plans** explicitly
loads a bounded, dated catalogue through one same-origin GET endpoint. The server
uses the supplier's explicit location field, rather than inferring coverage from a
package name. The first 50 validated plans are shown; discovery remains incomplete.

Each plan shows its USD catalogue price, validity, package or daily data allowance,
speed and supplied fair-use conditions. Missing fair-use details stay unknown.
Prices use integer arithmetic and the configured internal retail policy. An entry
is not a personal quote, purchase, reservation or promise of top-up eligibility.
Expired observations lose their prices and require an explicit refresh; the client
does not silently renew prices, poll the supplier or create orders.

Only the private backend has the eSIM Access key pair. The browser request contains
the selected country only. The fixed internal proxy rejects caller-selected URLs,
platforms, owners, credentials and financial routes, and returns a strict retail
projection. No wholesale cost, balance, customer identity, ICCID, installation
secret or provider credential is relayed. Neither account provisioning nor this
catalogue grants commercial rights. Checkout, paid issuance and delivery stay off.

All four existing interface languages remain available: English, Italian, Spanish
and Russian. Tokens/DeFi-LP observations, indicative covered-asset USD valuation,
the single ecosystem shelf, learning game and canonical card-preorder link remain.
Public mainnet observation does not enable mainnet sending or seed custody here.

Private source separately adds a signed Telegram customer-card read HTTP boundary.
It is not included in this public snapshot or mounted by the web image. Actual
customer-card activation still needs the accepted nonempty supplier contract,
immutable issuance-to-owner mapping, explicit commercial rights and acceptance.
A merchant's empty card list cannot become a customer's card count or balance.

Reproduce the web checks with Node 24 and Python 3:

```sh
node --test test/*.test.mjs
python3 -B -m unittest discover -s tool/tests
node tool/build.mjs
```

The public export remains an explicit file allowlist without private history,
backend/native code, customer records, operational configuration or credentials.
Source availability and automated checks do not constitute an independent audit,
an absolute security guarantee or Apple/Google approval.
