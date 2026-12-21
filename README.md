# Accounts Hub

The single copy of the hub code (amazon-hub/) and the HubAIO extension (hub-sync/), plus tests/.

Rules for anyone (or any Claude session) changing it:
- Pull before changing anything; push changes here. Never build a zip from another copy.
- Run `bash tests/run.sh` before a release; bump HUB_VERSION in amazon-hub/public/app.js.
- Never commit data/, databases, keys, tokens or webhooks.
- Install: upload amazon-hub.zip on System status, or the PowerShell command on the VPS.
