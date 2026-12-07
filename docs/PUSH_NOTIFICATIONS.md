# Browser Push Notifications

MOUAU Connect uses Web Push so a subscribed browser or installed PWA can show new-message, community-reply, and follower alerts while the site is closed. Users opt in from **Dashboard → Account → Notification Preferences → Browser Push Alerts**. Push delivery requires HTTPS, browser permission, an applied database migration, a deployed Supabase Edge Function, and VAPID keys.

## Supabase setup

1. Generate one VAPID key pair (for example, with `npx web-push generate-vapid-keys`). Keep the private key secret. Add the public key to the site's deployment environment as `NEXT_PUBLIC_VAPID_PUBLIC_KEY` and redeploy the site.
2. Apply `supabase/migrations/014_web_push_notifications.sql` after the existing migrations.
3. Deploy the `send-push` Edge Function and set its secrets:

   ```sh
   supabase secrets set --project-ref YOUR_PROJECT_REF \
     VAPID_PUBLIC_KEY="YOUR_PUBLIC_KEY" \
     VAPID_PRIVATE_KEY="YOUR_PRIVATE_KEY" \
     PUSH_WEBHOOK_SECRET="A_LONG_RANDOM_SECRET"
   supabase functions deploy send-push --project-ref YOUR_PROJECT_REF
   ```

   Use the same long random value for the SQL Vault secret below. The function uses the standard Supabase `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` secrets provided to Edge Functions.

4. In the Supabase SQL Editor, store the function URL and shared webhook secret in Vault. Replace the project reference and secret with your own values:

   ```sql
   select vault.create_secret(
     'https://YOUR_PROJECT_REF.supabase.co/functions/v1/send-push',
     'mouau_push_function_url'
   );
   select vault.create_secret(
     'YOUR_LONG_RANDOM_SECRET',
     'mouau_push_webhook_secret'
   );
   ```

5. Confirm the app is served over HTTPS, then users can enable alerts on each device/browser they want to receive them on. Permission must be granted by the user; the app never prompts automatically.

The migration keeps push subscriptions private with owner-only RLS. Notification inserts dispatch asynchronously through `pg_net`; if push delivery is unavailable, in-app notification inserts still succeed. Expired browser subscriptions are removed when a push provider reports them as gone.

## Scope

The existing database triggers create notifications for direct messages, community replies, and follows. Those notification types will be delivered as push alerts. Other notification types need a corresponding database notification row before they can trigger a push.
