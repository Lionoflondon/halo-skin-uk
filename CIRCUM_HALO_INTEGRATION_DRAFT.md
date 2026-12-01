# HALO–CIRCUM delivery integration draft

**Status:** Technical draft for joint validation. This is not an accepted CIRCUM contract and does not enable delivery.

## Scope

HALO needs CIRCUM to provide same-day delivery as its fulfilment partner. HALO remains responsible for its storefront, customer, order, inventory, payment and refund records. CIRCUM remains responsible for its delivery eligibility decision, delivery quote, dispatch and tracking events. Both parties must retain separately attributable financial records.

The existing CIRCUM `createSenderBookingQuote` callable is not suitable for HALO: CIRCUM `main` at `726a8d2436e540108374359080206e4530bceb22` requires a CIRCUM Sender identity, performs Sender quote logic, and stores the quote in `senderBookingQuotes`. HALO must not borrow a Sender identity, CIRCUM customer's session, or CORPVS CHRISTI transaction.

## Required partner contract

### Quote and eligibility

- HALO sends an authenticated, server-to-server request scoped to the HALO merchant. The request identifies the stable HALO order reference, pickup location, recipient/drop-off address, requested same-day service, and any parcel details CIRCUM requires.
- CIRCUM returns an authoritative eligible/ineligible decision. For an eligible request it supplies a unique quote reference, the quoted amount and currency, the service and delivery window offered, and the quote expiry. It returns a reason code for ineligible or unavailable requests.
- HALO uses the unexpired CIRCUM quote in its server-priced checkout. Browser-supplied eligibility or delivery prices are never authoritative. HALO does not hard-code a CIRCUM fee, coverage area, cutoff time, or promise.

### Paid-order dispatch

- HALO creates a delivery only after its own payment provider confirms the order is paid. A declined, abandoned, expired or unpaid order must not be dispatched.
- The dispatch request references the HALO order and accepted quote, includes the agreed pickup/drop-off details, and carries an idempotency key derived from the HALO order. Repeating the same request must not create another delivery.
- CIRCUM returns a durable delivery reference and initial status. Tracking information is returned only when CIRCUM supports it. HALO records that response against its own order before any separate broadcast/assignment action.
- If CIRCUM is unavailable or dispatch fails after payment, HALO keeps the order paid with fulfilment pending, records the failure, and exposes a safe retry/reconciliation path. It does not claim dispatch or delivery succeeded.

### Tracking and exceptions

- CIRCUM sends authenticated status events tied to the CIRCUM delivery reference and HALO order reference. Events need a unique event ID, event time, status, and any available tracking link or failure reason.
- The contract defines signature verification, replay protection, event ordering, retries, duplicate handling, retention, and the status vocabulary before callbacks are enabled.
- HALO maps only agreed CIRCUM statuses to its order lifecycle. Failed, returned, cancelled, delayed, and delivered outcomes require explicit definitions and recovery rules from both teams.

### Financial attribution

- Each HALO order records its HALO order ID, CIRCUM quote/delivery references, quoted currency and amount, delivery status, and any CIRCUM settlement/invoice reference supplied by the partner.
- HALO revenue, Stripe fees, refunds, inventory movements, CIRCUM delivery charges, and CIRCUM settlement obligations remain distinct ledger entries. No CIRCUM amount is inferred from a storefront label or prototype price.
- The parties must agree who collects the delivery charge, how adjustments/cancellations/refunds are treated, settlement timing, and the reconciliation report before accepting real orders.

## Security and isolation requirements

- Use a dedicated HALO merchant identity and staging credential with only quote, eligibility, dispatch, and tracking permissions agreed for this integration.
- Authenticate server-to-server requests and signed status callbacks; rotate credentials without sharing the value in source control, browser code, logs, or chat.
- Keep HALO, CORPVS CHRISTI, and CIRCUM Sender users, orders, payment IDs, quotes, deliveries, credentials, and settlement records separate.
- Store staging credentials in HALO staging Secret Manager. Do not use production credentials or production endpoints for acceptance.

## Staging acceptance

Before enabling CIRCUM delivery in checkout, verify with synthetic HALO staging orders:

1. An eligible address receives a CIRCUM quote; an ineligible address is rejected server-side with the agreed reason.
2. A declined, abandoned, or expired payment creates no CIRCUM delivery.
3. A successful test payment creates exactly one delivery; duplicate payment events and dispatch retries do not duplicate it.
4. Tracking and each agreed status, including a failed-delivery case, update only the corresponding HALO order and notify the HALO customer through the approved channel.
5. Cancellation/refund handling and delivery-fee attribution reconcile across HALO and CIRCUM records.
6. A CIRCUM outage leaves a recoverable paid HALO order and does not falsely mark it dispatched or delivered.

## Decisions CIRCUM must supply

- Supported HALO staging endpoint, authentication method, credential owner, and least-privilege scope.
- Required quote and dispatch request fields, response schema, API versioning, rate limits, timeout behavior, idempotency rules, and test fixtures.
- Server-side coverage, operating hours, same-day cutoffs, delivery windows, address/parcel restrictions, and the source of each eligibility decision.
- Quote amount/currency semantics, taxes/fees, expiry, who collects the charge, and the delivery settlement/reconciliation source.
- Delivery status vocabulary, signed callback format, event ordering/retry contract, tracking URL behavior, and failure/recovery support.
- Cancellation, failed-delivery, refund, return, and customer-notification responsibilities.
- Data retention and handling requirements for recipient addresses and contact details.

Until these decisions and the isolated test endpoint are supplied and accepted, HALO keeps the CIRCUM option disabled at secure checkout. This draft authorizes no production change, live payment, delivery, or settlement.
