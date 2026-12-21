# Amazon Accounts Hub

A private website for tracking Subscribe & Save lock dates, live subscriptions and spend across Amazon accounts (.co.uk, .de, .fr, .it, .es). Each user signs in with their own username and password and sees only their own data. New users join with an invite code.

## Install on the Windows VPS

1. Pick a subdomain, e.g. `hub.yourdomain.co.uk`.
2. Copy this folder to the VPS and double-click **install.bat** (it asks for Administrator).
3. Answer three prompts: the web address, an admin username and an admin password.
4. Add the DNS record the installer shows (an **A** record pointing the subdomain at the VPS IP).
5. Make sure your VPS provider's firewall allows ports **80** and **443**.

HTTPS certificates are fetched and renewed automatically. The hub starts by itself when the server reboots.

Everything lives in `C:\AmazonHub`:

| Path | What it is |
|---|---|
| `data\hub.db` | All users and data |
| `data\backups\` | One copy per day, last 14 kept |
| `logs\` | App, Caddy and access logs |

## Updating

Copy the new version of this folder to the VPS and run **install.bat** again. Your data and logins are kept.

## Inviting friends

Sign in, then open your name menu and choose **Invites & users**, then **New invite code**. The code is copied for you. Send it with the web address. Your friend picks their own username and password and starts with an empty dashboard. Codes work once. You can revoke unused codes and remove users from the same panel.

## Forgotten password

On the VPS, open PowerShell as Administrator and run:

```powershell
cd C:\AmazonHub
$env:HUB_PASSWORD = 'new-password-here'; node server.js --reset-password <username>; Remove-Item Env:HUB_PASSWORD
```

## HubAIO sync

Each user creates a token from their name menu: **HubAIO sync token**. HubAIO then posts to the hub:

```
POST https://<hub address>/api/sync/token
Authorization: Bearer <token>
Content-Type: application/json

{ "key": "<account sync key>", "domain": "uk|de|fr|it|es",
  "liveSubs": 37, "lockDate": "2026-10-29", "nextDelivery": "2026-11-05",
  "spend": { "2026-10": 512.40 }, "currency": "GBP|EUR",
  "accountName": "Hello, Test", "capturedAt": "2026-10-24T07:00:00Z" }
```

An array of up to 20 of these objects is also accepted. The sync key is shown on each account card.

If a profile can't reach the hub, HubAIO can copy the same object prefixed with `LEWIAIO1:` instead. Paste it into the hub, or press Ctrl+V anywhere on the page.

## Security notes

- Passwords are hashed with scrypt, and sign-in attempts are rate-limited.
- Sessions use HttpOnly, Secure, SameSite=Strict cookies and last 30 days.
- Sync tokens are stored hashed and shown only once.
- Card fields keep only the last four digits, enforced on the server.
- The app listens only on 127.0.0.1. Caddy is the only thing exposed to the internet.
