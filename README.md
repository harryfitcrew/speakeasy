# Steamboat's Speakeasy

A bar ordering app for your guests. They scan a QR code, join tonight's lobby, order drinks from their phones and watch the stats. Orders go to the bar phone.

- **The website** (this folder) is hosted free on GitHub Pages.
- **The database** is a Google Sheet, with a Google Apps Script that the website talks to.

Setting it up takes about 20 minutes and you only do it once.

---

## What's in this folder

| File | What it is |
|---|---|
| `index.html` | The guest app (join, order, my orders, stats, recap) |
| `bar.html` | The bar phone (queue, stock, messages, open and close the bar) |
| `sign.html` | The printable QR sign |
| `apps-script/Code.gs` | The back end. This goes into Google Apps Script, not GitHub Pages |
| `js/config.js` | **The only file you edit**: it holds your Apps Script link |
| `css/`, `js/` | Styles and code for the pages |

---

## Part 1: The Google Sheet and script

### Step 1. Create the Sheet
1. Go to **sheets.new** in your browser (signed in to your Google account). A blank spreadsheet opens.
2. Click **Untitled spreadsheet** at the top left and rename it **Steamboat's Speakeasy**.

### Step 2. Add the script
1. In the Sheet's menu, click **Extensions**, then **Apps Script**. A new tab opens with a code editor.
2. Click the project name at the top (**Untitled project**) and rename it **Speakeasy**.
3. In the editor you'll see a file called `Code.gs` with a few lines in it. Select all of them and delete them.
4. Open `apps-script/Code.gs` from this folder in any text editor (Notepad, TextEdit, or click it on GitHub and press the copy button). Copy everything.
5. Paste it into the empty editor.
6. Press **Ctrl + S** (or **Cmd + S** on a Mac) to save.

### Step 3. Run the setup
1. At the top of the editor, there's a drop-down list next to the **Run** button. Choose **setup**.
2. Click **Run**.
3. Google will ask for permission, because the script needs to edit your Sheet:
   - Click **Review permissions** and choose your Google account.
   - You'll see **"Google hasn't verified this app"**. That's normal for your own scripts. Click **Advanced**, then **Go to Speakeasy (unsafe)**.
   - Click **Allow**.
4. Wait until the log at the bottom says **Execution completed**.
5. Switch back to the Sheet tab. You'll now have these tabs: **Settings, Menu, Spirits, Mixers, Lobbies, Guests, Orders, Rejoin requests**. The menu is already filled with sample drinks.

### Step 4. Change the bar PIN
1. Open the **Settings** tab.
2. The **Bar PIN** is `1234`. Change it to your own number. This is what you'll type on the bar phone.

### Step 5. Publish the script as a web app
1. Back in the Apps Script tab, click the blue **Deploy** button (top right), then **New deployment**.
2. Click the gear icon next to **Select type** and choose **Web app**.
3. Fill in:
   - **Description:** `Speakeasy`
   - **Execute as:** **Me**
   - **Who has access:** **Anyone**
4. Click **Deploy**. (If it asks for permission again, allow it the same way as before.)
5. Copy the **Web app URL**. It looks like `https://script.google.com/macros/s/AKfy...long code.../exec`.

   Keep it somewhere safe; you need it in Part 2.

> **Check it worked:** paste that URL into a new browser tab. You should see a short message saying the bar is set up.

---

## Part 2: The website on GitHub

### Step 6. Create the repository
1. Sign in at **github.com** (create a free account if you need one).
2. Click the **+** at the top right, then **New repository**.
3. **Repository name:** `speakeasy`
4. Choose **Public**. (Free GitHub Pages needs a public repository. Nothing private is stored in it; your data lives in your Google Sheet.)
5. Click **Create repository**.

### Step 7. Upload the files
1. On the new repository page, click the link **uploading an existing file**.
2. Open this folder on your computer, select **everything inside it** (`index.html`, `bar.html`, `sign.html`, `README.md` and the `css`, `js` and `apps-script` folders) and drag it all onto the GitHub page.

   Drag the *contents*, not the folder itself, so `index.html` sits at the top level.
3. Wait for every file to finish uploading, then click **Commit changes**.

### Step 8. Connect the website to your script
1. In the repository, click the **js** folder, then **config.js**.
2. Click the **pencil icon** (Edit this file).
3. Replace `PASTE_YOUR_WEB_APP_URL_HERE` with the Web app URL from Step 5. Keep the quote marks around it:
   ```js
   API_URL: 'https://script.google.com/macros/s/AKfy.../exec',
   ```
4. Click **Commit changes**, then **Commit changes** again.

### Step 9. Turn on GitHub Pages
1. In the repository, click **Settings** (top menu), then **Pages** (left menu).
2. Under **Build and deployment**, set **Source** to **Deploy from a branch**.
3. Set **Branch** to **main** and the folder to **/ (root)**. Click **Save**.
4. Wait one or two minutes, then refresh the page. A box appears saying **Your site is live at** `https://YOUR-USERNAME.github.io/speakeasy/`.

Your links are:
- **Guests:** `https://YOUR-USERNAME.github.io/speakeasy/` (they'll normally arrive by scanning the sign)
- **Bar phone:** `https://YOUR-USERNAME.github.io/speakeasy/bar.html`

---

## Part 3: First test

1. On your phone, open the **bar phone** link. Enter your PIN.
2. Add it to your home screen so it's one tap away (Safari: Share, then **Add to Home Screen**. Chrome: menu, then **Add to Home screen**).
3. Type a name for the night (optional) and tap **Open the bar**.
4. Tap **Open sign** and print it, or show it on a laptop.
5. Scan the sign with another phone, join, and order a drink. You should hear a chime on the bar phone within a few seconds.
6. Tap **Making**, then **Done**, and watch the guest's phone update.
7. Tap **Close** when you're finished. Guests see their recap.

---

## On the night

- **Keep the bar page open with the screen on.** The page asks the phone to stay awake, which works in recent Chrome and Safari. If your phone still locks, set auto-lock to **Never** for the evening and keep it on charge.
- **Sound:** if you see a red bar saying **Sound is off**, tap it. Phones block sound until you tap the page once. On an iPhone, the silent switch may also mute it.
- **Speed:** guests' phones check for updates about every 8 seconds and the bar phone about every 4. Google's script takes a second or two to answer, so updates are quick but not instant.
- **Ran out of something?** Tap **Stock** and switch it off. Guests see it greyed out.
- **Someone's phone forgot them?** When they try their name again, they can ask to reconnect. You'll see a card on the bar phone; only approve it if it's really them.
- **Tapped the wrong button?** Tap **Undo** at the bottom of the bar screen (available for 10 minutes after your last tap).
- **Closing:** if drinks are still in the queue, you'll be asked whether to count them as served (so they stay in the stats) or cancel them.

---

## Changing the menu

Everything is in the Google Sheet. Changes show up on guests' phones within about a minute.

**Menu tab**, one row per drink:

| Column | Meaning |
|---|---|
| Category | The section it appears in. Sections appear in the order they first appear in the list |
| Drink | Name shown to guests |
| Emoji | One emoji shown beside it |
| Units | UK alcohol units for one standard serve (see below). 0 for soft drinks |
| Main spirit | Which spirit it counts as in the pie chart (for cocktails and shots). Leave blank for beer and wine |
| Alcoholic | Ticked if it should count on the leaderboard |
| Allow double | Ticked if guests can ask for a double (units are doubled) |
| Allow tall/short | Ticked if guests can choose tall or short |
| In stock | Untick when you run out |
| Description | Short line under the name |

**Spirits tab:** the spirits for **Build your own**, with units for a single 25 ml measure (1 unit for 40% spirits).
**Mixers tab:** the mixers for **Build your own**. A mixer ordered on its own counts as a soft drink.

**Working out units:** strength (%) × volume (ml) ÷ 1000. For example, a pint (568 ml) of 4% lager is 4 × 568 ÷ 1000 = 2.3 units.

To add a new tick box cell, select the cell and use **Insert**, then **Checkbox**.

---

## Changing the script later

If you ever edit `Code.gs` in Apps Script, the live app won't change until you publish a new version:

1. **Deploy**, then **Manage deployments**.
2. Click the **pencil icon** on your deployment.
3. Under **Version**, choose **New version**, then click **Deploy**.

The URL stays the same, so you don't need to touch `config.js`. (Don't use **New deployment** for updates, because that creates a new URL.)

---

## Troubleshooting

| Problem | Fix |
|---|---|
| "The app is not connected yet" | `js/config.js` still has the placeholder. Do Step 8 |
| "Can't reach the bar right now" | Check the URL in `config.js` ends in `/exec`, and that **Who has access** is **Anyone** (Step 5) |
| "The Sheet is not set up yet" | Run **setup** in Apps Script (Step 3) |
| Wrong PIN on the bar phone | Check the **Settings** tab. If you change the PIN, the bar phone asks for the new one |
| Edited the script but nothing changed | Publish a new version (see **Changing the script later**) |
| Website shows an old version | GitHub Pages can take a few minutes to update. Refresh the page |
| A guest can't join | The bar must be open, and they need tonight's code. Old signs won't work on a new night |

---

## Good to know

- **Your data** stays in your Google Sheet: guest names, emojis and orders. Nobody else can open the Sheet unless you share it.
- **Who can see what:** anyone with tonight's code can join and see that night's stats (names, emojis and unit totals). The all-time hall of fame is visible to anyone who joins. The bar controls need your PIN.
- **The hall of fame** matches guests across nights by name, so "Alex" one week and "alex" the next count as the same person.
- **Clearing old data:** delete rows from the **Orders**, **Guests**, **Lobbies** and **Rejoin requests** tabs. Keep the header row.
- The QR code generator is [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) by Kazuhiko Arase (MIT licence).
