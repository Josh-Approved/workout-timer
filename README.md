# Free Workout Timer

An interval timer for Tabata, HIIT, and any work/rest workout you want to run on a phone. No paywall, no ads, no tracking, no accounts.

## What it does

Build a timer once, run it as many times as you want. Set work and rest durations, number of rounds, and any number of sets. Audio cues, haptics, and voice countdowns guide you through the workout. The screen stays awake while a timer is running.

## Who it's for

Anyone who's tired of paywalls, ads, and account walls in workout timer apps. If you've bounced off the price or the upsells elsewhere, this is the same shape of tool with none of that. Every feature is free, with no ads, no tracking, and no accounts.

## How to get it

Free on the [App Store](https://apps.apple.com/us/app/workout-timer-josh-approved/id6767314178) and [Google Play](https://play.google.com/store/apps/details?id=com.joshapproved.freeworkouttimer), no account, nothing to sign up for.

Or run it locally, see below.

## Run it locally

You'll need [Node.js](https://nodejs.org/) and the Expo Go app on your phone, or an iOS simulator / Android emulator.

```bash
git clone https://github.com/Josh-Approved/workout-timer.git
cd workout-timer
npm install
npm start
```

Then scan the QR code with Expo Go (or press `i` for iOS simulator, `a` for Android emulator).

## Privacy

Your timers are saved on your phone, and the app never sends them to us. On Android they can also be in your phone's own backup. No accounts, no ads, and we don't track what you do.

In class mode (beta), the workout travels inside the class code, and the instructor's pauses and skips pass between the phones, end-to-end encrypted, through free public relays we don't run and can't read.

One thing to know: **version 1.2.2 and earlier check for updates each time they start.** That goes to Expo, which makes the update tool, with a random ID for your copy of the app and, if the last start failed, part of the error message. Later versions don't contact Expo.

[PRIVACY.md](PRIVACY.md) has the rest, including the other companies involved.

## License

MIT, see [LICENSE](LICENSE).

## Feedback

Email [feedback@joshapproved.com](mailto:feedback@joshapproved.com) with bugs, feature requests, or anything else.
