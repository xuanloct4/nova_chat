# SECURITY NOTES

## Protected server-owned fields
These fields live in `users/{uid}` and cannot be written by the browser:
- plan
- billingStatus
- stripeCustomerId
- subscriptionId
- subscriptionPriceId
- cancelAtPeriodEnd

## Why DevTools cannot unlock Pro
The `/api/chat` endpoint ignores any plan sent by the browser. It verifies a Firebase ID token, then reads the current plan directly from Firestore with the Admin SDK.

## Webhook security
Paid access is granted only from verified payment webhooks:
- payOS: HMAC SHA-256 signature over webhook data + amount/order validation.
- Stripe: `stripe.webhooks.constructEvent()` verifies `Stripe-Signature`.
Payment event documents make webhook processing idempotent.

## Quotas
Daily and per-minute counters are updated in Firestore transactions by the server. Firestore Rules deny client writes to those counters.

## Secrets
`OPENAI_API_KEY` and `STRIPE_CONFIG` are Cloud Secret Manager values bound to the Cloud Function. Do not commit them to this zip or source control.

## Before production
Add:
- Privacy Policy
- Terms of Service
- Refund/cancellation policy
- Abuse monitoring
- Budget alerts/spend caps
- Logs/alerts for webhook failures
- Payment-provider tax/business compliance
