# Blocked visitors

Admin > Blocked visitors (`/admin/blocking`). The `access_blocks` table is the source of truth.

1. **The site** reads the list in `middleware.ts` (refreshed every 15 seconds) and blocks on its own.
2. **Cloudflare** gets the same list as one custom rule, if connected. Only the rule with the ref
   `dermaspace_access_blocks` is touched.

Payment, cron, internal and inbound mail paths stay open. They check their own signatures.

## Setup, in this order

1. Run `scripts/740-access-blocks.sql`. Until then the 22 original countries stay blocked and the page is read-only.
2. In Cloudflare, create an API token with one permission, **Zone > Zone WAF > Edit**, limited to this domain.
3. In Vercel, add `CLOUDFLARE_FIREWALL_TOKEN` (that token) and `CLOUDFLARE_ZONE_ID` (on the domain's
   Overview page in Cloudflare), then redeploy. Press "Send list again" on the page.
4. In Cloudflare, set SSL/TLS to **Full (strict)**. "Flexible" puts Vercel into a redirect loop.
5. In Cloudflare DNS, turn on the orange cloud for the root domain and `www`. Cloudflare cannot block
   anyone before this. Turn it off again to undo.

Vercel recommends against a proxy in front of it and needs
`http://<domain>/.well-known/acme-challenge/*` to reach it, without redirects or caching, to renew
certificates: https://vercel.com/docs/security/reverse-proxy

With the orange cloud on, visitors from a blocked country see Cloudflare's block page, not the
`/blocked` waitlist page.

## Locked out?

Delete the row: `DELETE FROM access_blocks WHERE kind = 'ip' AND value = '<address>';`. If Cloudflare is
the one blocking you, disable the rule "Blocked visitors (managed in Dermaspace admin)" there.
