# Food Margin Manager

စားသောက်ကုန်လုပ်ငန်းအတွက် ဆော့ဝဲရေးမယ် ဝန်ထမ်းစားရိတ် ကုန်ကြမ်းစားရိတ် ဆိုင်ခွန် နေ့စဉ် ကုန်ကျငွေ ပစ္စည်းတစ်မည်ခြင်းစီ ဈေးနှုန်းတွေကို အလွယ်တကူပြင်နိုင်ထည့်နိုင်အောင် လုပ်ပေးပါ

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://food-margin-manager.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/58313157-2d2a-45ae-aa06-be7ea1f61065).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

## Telegram bot order sync (local network)

This connects to an **existing** bot by reading its `data/orders.json` file. It
does not use a bot token, start another Telegram poller, or publish a server.
Use Node.js 22.13 or newer.

1. Keep the existing Telegram bot running from its project directory. Find the
   absolute path to its `data/orders.json` file (the bot creates this file after
   the first confirmed order).
2. In this project, create `server/.env` with one line:

   ```text
   BOT_ORDERS_FILE=/absolute/path/to/your/bot/data/orders.json
   ```

   On Windows, use forward slashes, for example
   `BOT_ORDERS_FILE=C:/Users/you/my-bot/data/orders.json`. This local file is
   ignored by Git.

3. In a terminal, run `npm install` once and then `npm run local:start`. Keep
   this terminal open. It prints a local Wi-Fi address and a six-digit pairing
   code. If the bot has not created `orders.json` yet, sync will begin when the
   file appears.
4. Connect the phone and computer to the same Wi-Fi. Open the printed address
   on the phone, sign in as the owner, open **နေ့စဉ်အရောင်း**, and enter the
   pairing code. Confirmed orders—including the existing confirmed history—are
   added in batches; new orders are checked every 15 seconds. The bot’s order
   details appear on the sale and can be removed there. Their ingredient cost
   and profit are intentionally not calculated.

Use this only on a trusted Wi-Fi network. The pairing token stays in memory and
is cleared when the owner signs out or reloads the page. In either case, run
`npm run local:pair-code` in a second terminal to create a new pairing code,
then pair again; this replaces the prior device's token. Keep both the bot and
local app running for automatic sync. Imported sales are stored in that
browser's local data and are not included in a hosted app origin. Restoring a
backup that already contains the same bot sales can create duplicates; check
the sales list before importing history again.

## Offline Myanmar voice entry

## Chrome မှ တင်၍ အော့ဖ်လိုင်းသုံးရန်

1. နောက်ဆုံးပြင်ဆင်ချက်များကို Lovable မှ Publish လုပ်ပါ။
2. Android Chrome တွင် https://food-margin-manager.lovable.app ကို အင်တာနက်ရှိစဉ် ဖွင့်ပါ။ Editor preview မှ တင်သုံး၍ မရပါ။
3. “အင်တာနက်မရှိဘဲ ပြန်ဖွင့်နိုင်ပါပြီ” ပြသည်အထိ စောင့်ပြီး “ဖုန်းထဲတင်ရန်” နှိပ်ပါ။ ခလုတ်မှ Chrome မေးခွန်းမပေါ်လျှင် ⋮ မီနူးမှ “Install app” သို့မဟုတ် “Add to Home screen” ရွေးပါ။
4. အက်ပ်ကို ပိတ်ပြီး အင်တာနက်ပိတ်ကာ ဖုန်းပေါ်ရှိ အိုင်ကွန်မှ ပြန်ဖွင့်စမ်းပါ။

စာရင်းနှင့် အကောင့်များသည် ဖုန်း၏ Chrome ဒေတာထဲတွင် သိမ်းထားပါသည်။ Incognito မသုံးပါနှင့်၊ Chrome site data မဖျက်ပါနှင့်။ ပိုင်ရှင်စာမျက်နှာမှ Backup ထုတ်သိမ်းထားပါ။ Preview နှင့် published လိပ်စာများသည် သီးခြားဒေတာဖြစ်ပြီး စာရင်းများအတွက် Backup ဖြင့် ပြောင်းရွှေ့နိုင်ပါသည်။ အသံဖြည့်ခြင်းမှာ သီးခြား Nara companion လိုအပ်ဆဲဖြစ်ပြီး Chrome တွင် တင်ရုံဖြင့် Android အသံစနစ် အလိုအလျောက်မပါလာပါ။

### Local Nara companion

Nara SAR runs locally through a Python 3.11 companion process. The model is not
included in Git because its INT8 acoustic model is about 366 MB. On macOS with
Homebrew, install Python and run the downloader from the repository directory:

```sh
brew install python@3.11
python3.11 scripts/setup_nara.py
```

If a Hugging Face download is interrupted, rerun the setup command; partial
downloads are resumed. Then run the companion server in one terminal and the
app in another:

```sh
python3.11 scripts/nara_voice_server.py
npm run dev
```

The companion binds to `127.0.0.1` and transcribes audio locally. See `NOTICE`
for Nara SAR and upstream model attribution.
