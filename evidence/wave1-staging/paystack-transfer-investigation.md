# Paystack Transfer investigation (2026-12-04)

## API shape (ZA)

| Step | Endpoint | Notes |
| --- | --- | --- |
| List banks | `GET /bank?currency=ZAR` | Collect `bank_code` for seller UI |
| Create recipient | `POST /transferrecipient` | `type=basa`, name, account_number, bank_code, currency=ZAR |
| Initiate transfer | `POST /transfer` | `source=balance`, amount (cents), recipient, reference, currency=ZAR |
| Webhooks | `transfer.success` / `transfer.failed` / `transfer.reversed` | Need `PAYSTACK_WEBHOOK_SECRET` |

Test-mode transfers are reported as success by Paystack without real bank movement; live transfers debit merchant balance.

## Code status

- Migration **0036**: `provider_transfer_id` / `transfer_status` / `transfer_updated_at`
- Migration **0037**: `payout_bank_profiles.provider_recipient_code`
- `inspectPaystackTransferCapability()` — honest blockers
- `schedulePaystackTransfer()` — ZA basa workflow **gated** by `PAYSTACK_TRANSFERS_ENABLED`
- Default: flag off → HTTP **501** (not unexplained)

## Authorisation gate

Do **not** set `PAYSTACK_TRANSFERS_ENABLED=true` until:

1. Staging Paystack **test** secret is set
2. Owner explicitly authorises a sandbox transfer test
3. Beneficiary profile has `bank_code` + `reviewed_offline`

Live Transfer / live payments remain forbidden without separate approval.
