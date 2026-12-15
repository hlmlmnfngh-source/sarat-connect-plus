# Taking real payments with Lahza

Stripe can't open a platform account from Palestine, so Sarat can take card
payments through [Lahza](https://lahza.io), the gateway behind Bank of
Palestine's online payments. Stripe stays the default; nothing changes until
the switch below is flipped.

## How money moves

1. The buyer pays the platform's Lahza account (Visa, Mastercard, Apple Pay, USD).
2. `lahza-verify` reads the payment back from Lahza and activates the order.
   The seller's share goes to their pending wallet balance, minus the plan
   commission, exactly as with Stripe.
3. When the buyer accepts the delivery, the share moves to the available
   balance.
4. The seller saves bank details in their wallet and requests a withdrawal.
5. Staff transfer the money from the platform's bank account, then press
   "حوّلت المبلغ" on `/admin/withdrawals`. Rejecting puts the amount back.

Lahza has no split payments or automatic payouts, which is why step 5 is manual.
Refunds go back through Lahza in full from the platform's balance.

Paid seller plans (Pro, Business) are billed by Stripe only, so they show
"قريباً" while Lahza is the provider.

## Setup

1. Open a Lahza merchant account (Bank of Palestine's payment gateway page) and
   set the dashboard currency to USD.
2. In Supabase → Edge Functions → Secrets, add `LAHZA_SECRET_KEY` (test key
   first, then the live one).
3. Deploy the functions: `create-checkout`, `lahza-verify`, `refund-order`,
   `admin-withdrawals` (all with JWT verification on).
4. Apply migration `20261215100000_lahza_payments.sql`.
5. Switch the provider:

   ```sql
   UPDATE public.payment_settings SET provider = 'lahza', updated_at = now();
   ```

   Switch back with `provider = 'stripe'`. Orders keep the provider they were
   paid with, so refunds still go to the right one.

## Testing with a test key

- Buy a service with a Lahza test card; you should land on `/payment/lahza`
  with "تم الدفع بنجاح" and the order active.
- Close the tab during payment, then open `/orders`: the pending order is
  checked again with Lahza.
- Request a refund from the buyer dashboard while the order is active.
- As a seller, save bank details in the wallet, request a withdrawal, and mark
  it paid on `/admin/withdrawals`.

## Known gaps

- Lahza documents no webhooks, so confirmation depends on the buyer returning
  to the site or opening `/orders`. A payment that is never checked stays
  visible in the Lahza dashboard and can be confirmed by staff calling
  `lahza-verify` for that order.
- The amount check expects Lahza to report amounts in cents, as its docs say.
  If the test payment shows "في مشكلة بمبلغ الدفع", the unit differs and
  `lahza-verify` needs adjusting.
