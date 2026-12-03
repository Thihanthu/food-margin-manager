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
