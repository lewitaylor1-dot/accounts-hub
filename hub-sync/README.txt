LEWI AIO HUB SYNC
=================

Reads this profile's Amazon stores on a schedule and sends the results to your Accounts Hub (hub.taylorcrest.co.uk).

What it reads, for each store the account uses (.co.uk .de .fr .it .es):
  - new orders: the card used, items, quantities and prices
  - Subscribe & Save: live subscriptions, the last day to edit, and the next delivery
  - this month's spend

It only reads pages. It never buys, edits, skips or cancels anything.


INSTALL IN A CHROME PROFILE
---------------------------
1. Put the hub-sync folder somewhere permanent. Chrome loads it from there, so don't delete or move it afterwards.
2. In that profile, go to chrome://extensions and turn on Developer mode.
3. Click Load unpacked and pick the hub-sync folder.
4. Click the extension's icon, then Settings, and fill in three things:
     Hub address   https://hub.taylorcrest.co.uk
     Sync token    from the hub: your name menu > HubAIO sync (one token covers all profiles)
     Sync key      from the hub: Accounts page > this account's card > Copy (different for each account)
5. Click "Save and test". You should see the account's email and its stores.
6. Click "Run now" for the first run.


INSTALL IN MULTILOGIN (MIMIC PROFILES)
--------------------------------------
1. Copy the hub-sync folder into C:\Users\<you>\mlx\custom_extensions\mimic\
2. Restart any open profiles. The extension appears in every Mimic profile.
3. In each profile, open the extension's Settings and enter that account's own sync key.
   The hub address and token are the same in every profile.


WHEN IT RUNS
------------
- At 07:00, 12:00, 17:00 and 22:00. You can change these in Settings.
- Also 2 minutes after the profile opens, if the last run was more than an hour ago.
- The profile must be open for a run to happen. Each run works in its own minimised window, which closes when it's done.


UPDATING
--------
Replace the files in the folder. Then click the refresh arrow on the extension card at chrome://extensions. In Multilogin, restart the profile instead.


IF SOMETHING LOOKS WRONG
------------------------
Run it once, then open Settings and click "Copy diagnostics for Claude" and paste the result to Claude.
The diagnostics contain outlines of the store pages, not passwords.

TOOLS (from Lewi AIO)
---------------------
Click the HubAIO icon, then Tools. The number on the Tools button shows how
many tools work on the page you are on. Nothing runs until you press Run;
each tool draws its own panel on the page.

  Buying       Prep Extractor          Your Orders > Not Yet Dispatched
  Listing      ASIN Inventory Check    any Seller Central page
               Add to Inventory        Seller Central > Add Products via Upload
  Tidying up   Cancel Subscribe & Save Subscribe & Save > Your Subscriptions
                                       (.co.uk, .de, .fr, .it, .es - on EU
                                       stores, try one item with Dry run first)

HubAIO replaces Lewi AIO. Once the tools work here, remove Lewi AIO from
chrome://extensions so the Subscribe & Save panel does not appear twice.
