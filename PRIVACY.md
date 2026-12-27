# Privacy

Your timers are saved on your phone and never sent to us. There are no accounts and no sign-in, and we don't track what you do. On Android, Google's scanner tells Google how it's working when you scan a class code.

The app is not sealed off from the internet. This page lists what goes out, and where else what you save can go.

## Class mode (beta)

Class mode lets an instructor run one workout across the phones in a room.

- **No account, ever.** Phones join by scanning the instructor's class code.
- **The workout travels inside the code.** The class code holds the workout (its name, timings and interval names, which a very long workout leaves out), its start time, and the keys for the class. Anyone who scans the code, or a photo of it, gets all of that and can follow the class. Every phone in the class can show the code again.
- **We don't run a server.** The instructor's pauses and skips pass between the phones through free, public servers called relays. We don't own, operate or pay for them. Phones connect to them only while they're in a class.
- **The relays can't read the messages.** Each one is locked (end-to-end encrypted) with the class's key. The messages hold the start time, pauses and skips, not the workout. The relays can see your phone's internet address, when it connects, when a message is sent and how big it is, and random labels for the class.
- **A scrambled copy waits there.** So a phone that arrives late can catch up, the relays keep the latest scrambled message from the instructor's phone until a newer one replaces it or the relay clears it out. We don't control how long that takes.

## Camera

The app asks for the camera only when you join a class, to read the class code. The picture stays on your phone and isn't saved.

## The on-screen timer

While a workout runs, the Lock Screen timer on iPhone, or the notification on Android, shows your timer's name and the current interval. Anyone who can see your screen can read that, and your phone may pass it on to a watch or another device, depending on your settings.

## Where else what you save can go

- **In your phone's own backup, if you have it on.** Android includes this app's data, your timers too, in the device backup it makes for you. On iPhone, versions after 1.2.2 are included in iCloud and computer backups. Version 1.2.2 and earlier leave your timers out, so don't count on them being there on a new or restored iPhone. That backup is yours. It runs on your account, which you control. We don't operate it and can't see it.
- **Not in a file.** The app has no export, so it never makes a file of your timers for you to send anywhere.
- **Links you tap.** Links open in your browser. The ones in More from Josh Approved go to joshapproved.com, which passes you on to the App Store or Google Play. The app records nothing about the tap.

## Other companies involved

- **Expo, for app updates.** Expo makes the update tool built into the app. It lets us send a fix straight to your phone, without waiting for the store. Each time the app starts, it asks Expo's servers whether there's an update. Expo receives your internet address, the app version, whether you're on iPhone or Android, and a random ID created for your copy of the app. If the app failed to start last time, Expo also gets part of the error message. The check isn't used to send your timers. Expo says it doesn't use this for advertising or combine it with data from other apps. Version 1.2.3 is the one version that doesn't check.
- **Google, when you scan a class code on Android.** The app uses Google's barcode reader. The picture stays on your phone. The reader tells Google how it's working: your phone model and system version, the app's name and version, a random ID, details such as the picture size, and its speed and errors. Like any connection, it also shows Google your internet address. There's no setting to turn that off. On iPhone, Apple's scanner does this job on the phone.
- **Apple or Google, for tips and ratings.** The app contacts their store when you open Support, to show the tip amounts, and when it asks if you'd like to rate it. They handle any payment or review. We never see your card details.
- **The public relays, if you're in a class.** What they can see is described above.

## What we hold

We don't have your timers. What we do have is the feedback people email us, and what Apple and Google show every developer (and Expo): totals, such as how many people installed an app, plus crash reports, tips and reviews.

A feedback email comes from your own mail app, so we get your address and whatever you wrote. It includes your app version, phone model, system version, language, and the time. If you're reporting a bug, it also includes a short technical log unless you turn that off. The log has things like your phone's volume and whether sound went to the speaker or headphones. The app leaves your timers' names out of that log, and you can read it before you send it.

We don't sell any of this, and there are no ads.

## Questions

Email [feedback@joshapproved.com](mailto:feedback@joshapproved.com). The source code is public at https://github.com/josh-approved/workout-timer.
