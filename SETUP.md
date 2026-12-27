# Loose Leaf CMS: setup (about 10 minutes, on a computer)

## 1. Add the script to the release schedule Sheet

1. Open the **micro/Maker release schedule** Sheet, then **Extensions → Apps Script**.
2. If the editor already has code in it, stop and add a new file (**+ → Script**) instead of replacing what's there. If it only has an empty `myFunction`, delete that.
3. Paste in the whole of `apps-script/Code.gs`. Save.
4. Choose **setup** in the function menu at the top and click **Run**. Approve the permissions (it's your own script: **Advanced → Go to project**). It asks for your Sheets, to see and download files in Drive (which guest files are in, Living Classical scripts and rundown docs), and to connect to an external service (that's how it reads the words in a rundown doc without permission to edit docs).
5. The log shows your **passphrase**. Copy it. To use your own instead: **Project Settings → Script Properties → TOKEN**.

This adds a **Guests** tab and a **Living Classical** tab for ticks. Nothing on Release Schedule changes, and the Living Classical scheduler and docs are only read.

The log also says what it found for Living Classical, such as "3 monthly tabs, 9 scripts, 2 of 2 rundown docs read".

## 2. Put it online

1. **Deploy → New deployment → gear → Web app**.
2. Execute as **Me**. Who has access: **Anyone**. (The app has to be able to reach it. The passphrase is the lock.)
3. **Deploy**, and copy the **Web app URL** ending in `/exec`.

## 3. Turn on the app

1. In the GitHub repo: **Settings → Pages → Deploy from a branch → main, / (root) → Save**.
2. After a minute or two, open **https://tylerkline-mus.github.io/loose-leaf-cms/**.
3. Paste in the URL and the passphrase. Do this once on each device.

## Updating the script later

Paste the new `Code.gs` over the old one, save, run **setup** (approve anything new it asks for), then **Deploy → Manage deployments → pencil → New version → Deploy**. That keeps the same URL. Changes to the app alone need none of this.
