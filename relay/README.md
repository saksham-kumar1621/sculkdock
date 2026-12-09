# SculkDock Friends Ephemeral Relay (Cloudflare Workers Free Tier)

This optional, ultra-lightweight serverless worker enables **automatic live friend requests and real-time Co-Op IP syncing** across SculkDock desktop users — **₹0 / $0 monthly cost** on Cloudflare Workers Free Tier.

> Without deploying a relay, SculkDock Friends works immediately in **Zero-Server Friend Card (`SD-FR1:...`) Mode**!

## Deploy in 2 Commands

```bash
cd relay
npx wrangler login
npx wrangler deploy
```

Wrangler outputs your URL, for example:
`https://sculkdock-friends-relay.<your-subdomain>.workers.dev`

Paste that URL into **SculkDock -> Co-Op Hub -> Friends Squad -> Relay Setup** and share it with your squad!

## Security & Privacy
- Every API payload requires an **Ed25519 cryptographic signature** matched against the sender's `FriendCode` suffix (`Name#4HEX`).
- Live Co-Op addresses expire automatically after **65 seconds** (`PRESENCE_TTL_MS`).
- Zero passwords, zero email addresses, and zero analytics.
