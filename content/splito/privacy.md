# Splito privacy policy

Last updated 28 December 2026

Splito helps you keep track of shared expenses with friends and groups. It's made by Nidus Labs, the studio of Jatin, an independent developer in India. This policy explains what Splito collects, why, who it's shared with, and what you can do about it. Questions go to [support@niduslabs.dev](mailto:support@niduslabs.dev).

The short version: Splito collects only what it needs to split expenses with the people you choose. There are no ads, no tracking across apps or websites, and your data is never sold.

## What Splito collects

| What | Why |
| --- | --- |
| **Your sign-in account**: your name, email address (with Apple, this can be a private relay address) and account ID from Google or Apple | To create your account and sign you in. Splito never sees your Google or Apple password. |
| **An Apple sign-in token**, if you sign in with Apple | So Splito can revoke its access to your Apple ID when you delete your account or remove Apple as a sign-in method. It's deleted, and revoked with Apple, when you do. |
| **Passkeys**: the public half of each passkey you add, its name and when it was last used | To sign you in with Face ID, Touch ID or your device's lock. The private key never leaves your device. |
| **What you record**: groups, expenses, amounts, notes, categories, payments, and the edit history of each | This is the app. It's shared with the people in each expense, payment or group. |
| **Bill items**: the items and charges of a bill you scan, pick or paste (names and amounts), once you save them | To split a bill by what each person had. They're shared with the people on the bill, like the rest of an expense. |
| **Your UPI ID**, if you add one | So people you share with can pay you in their own UPI app. Splito only shows the ID. It never starts, sees or handles a payment. |
| **Sessions**: your device's name and platform, and when it was last used | So you can see where you're signed in and sign out a device. |
| **A push token** for each device, if you allow notifications | To tell you when someone adds an expense or a payment. |
| **Reminders**: who sent a reminder to whom, and when | To limit reminders to one a day per friend. Deleted after 48 hours. |
| **Crash, error and performance reports**: what went wrong or was slow, your device model and OS, and your Splito account ID | To find and fix bugs. Splito strips what you've recorded, email addresses and sign-in tokens before a report is sent, though an error message can occasionally still contain a name or a description. Performance timings come from about 1 in 10 sessions. |
| **Your IP address and request details**: the page or action, your app version and your network provider | To keep Splito running and limit abuse, such as too many sign-in attempts. They're in server logs, kept for 7 days. |

## Scanning a bill

Splito reads a bill you scan, pick or share. Some app orders are read entirely on your phone, and nothing about them is sent. For other bills, the photo, or the text your phone read from it, is sent to Splito's server and read by an AI model on Cloudflare (Workers AI), which sends the items back. Before sending, the photo is made smaller and its location and camera details are removed. Neither Splito nor Cloudflare keeps the photo or its text, logs them, or uses them to train AI, and nothing is saved until you check the items and tap Save. Splito keeps only who did each read and when, for 48 hours, to limit how many a day one person can do.

## Speaking an expense

You can hold Add expense and say an expense, such as "Dinner 2400 with Krrish". Splito uses the microphone only while you hold the button, and only after you allow it. When you let go, the recording is sent to Splito's server, where AI models on Cloudflare (Workers AI) turn it into text and fill in the expense. The names of your friends and groups, and the expense you're changing if there is one, go with it so names are matched correctly. Splito doesn't keep the recording or its text, or write them to its logs. Cloudflare doesn't keep them after answering, or use them to train AI. No expense is saved until you check it and tap Save. Splito keeps only who used voice and when, for 48 hours, to limit how much one person can use it in a day.

Older versions of Splito use your phone's own speech recognition instead: on-device where your phone and language support it, otherwise through Apple's speech service (iPhone) or Google's (Android), under their privacy terms. Those versions don't send the recording or its text to Splito's server.

## Joining the Android test

You can join Splito's Android test at niduslabs.dev/splito/android. You don't need a Splito account. The page asks for the email address of your Google Play account and uses it only to add you to the test. Splito passes it to Google Play and doesn't store it.

- **Google Play** gets your email address, because the test is open only to the addresses on its tester list. A separate Google account of ours manages that list. Your address stays on it until we clear the list after the test, or until you ask us to remove it.
- **Cloudflare** runs the page and checks that you're not a bot (Turnstile). For that check, Cloudflare gets your IP address and details about your browser. Your IP address is also used to limit how often one connection can try.

To leave the test or be removed from the list, email [support@niduslabs.dev](mailto:support@niduslabs.dev).

## How people connect

Nobody can find you in Splito: there's no search by name or email, and Splito doesn't ask for phone numbers or read your contacts. People connect only through links someone chose to share:

- **Invite links.** Someone who isn't on Splito is just a name, private to whoever added them. They can be sent an invite link for that name. Anyone who opens it sees who sent it, the name they were given, and how many expenses and groups are under it; once signed in, they also see the balances. If they accept, those entries join their account. The link works once and for 30 days, and the sender sees which account used it.
- **Friend links.** Anyone who opens your friend link can become your friend after a short confirm. You see everyone who joined through it, and you can block any of them or reset the link so it stops working.
- **Group links.** Anyone who opens a group's link can join the group and see its expenses. If the group has people added by name only, the joiner can say which one they are, and the group sees it.

A link shows a preview in the app you share it in. For an invite link that's your name, the name you gave them and how many expenses and groups are under it. For a friend link it's your name, and for a group link the group's name. The chat app and anyone the link is forwarded to can see that preview, so share links only with the people they're for.

When you tap a button on an invite page to get the app, the page copies the invite link to your clipboard. If you then install Splito, the app reads that invite once: on Android from Google Play's install referrer, on iPhone from your clipboard only when you tap Paste. It's used only to open that invite.

## Information about people who haven't joined

You can add a friend by name before they use Splito. Only that name is stored, private to you and to any group you add them to, so the expenses you share are waiting if they join through your invite. It isn't linked to anyone's account until they accept. If someone added you and you'd like that removed, ask them, or email [support@niduslabs.dev](mailto:support@niduslabs.dev).

## Who can see your information

- **People you share with.** The people in an expense, payment or group see your name, your part in it, and its notes and history. Your friends and the people in your groups see your UPI ID if you've added one, including anyone who joins a group through its link.
- **Nidus Labs.** To answer support requests and keep Splito running, the developer can look up your account and what you've recorded. Every lookup in the support tools is logged.
- **Nobody else.** Splito has no public profiles and no search for strangers.

## Services Splito relies on

Splito uses these companies to run. Each handles data only to provide its service:

- **Cloudflare**: runs Splito's server, keeps its logs for 7 days and its encrypted backups for 14 days, reads the photo or text of a bill you scan, pick or paste to find its items, and turns an expense you speak into text and fills it in (Workers AI). It doesn't keep the photo, recording or text after answering, or train on them. For the Android test, it passes the email you enter to Google Play and runs the bot check.
- **Google ML Kit** (Android): reads the text of a bill on your phone first. ML Kit sends Google anonymous usage statistics. On iPhone, Apple's on-device text recognition (Vision) is used.
- **PlanetScale**: hosts Splito's database, in Mumbai, and keeps its own backups of it for 2 days.
- **Google and Apple**: sign-in, and, in older versions of Splito, speech recognition when you speak an expense and your phone can't do it on-device (Apple on iPhone, Google on Android). They receive the audio only for that, under their own privacy terms.
- **Expo, Apple and Google**: deliver notifications. A notification's text (who added what, the description and the amount) passes through Expo and then Apple's or Google's push service to reach your device. When one person makes many changes at once, Splito holds the rest of their notifications on Cloudflare for up to an hour and then sends one summary. When people are picking their items on a bill, Splito waits up to an hour and sends one notification with your part.
- **Sentry**: receives the scrubbed crash and error reports, kept for 30 days.
- **Cloudflare Web Analytics**: counts page views on niduslabs.dev, Splito's website. It uses no cookies and doesn't identify you.

Some of these are outside India, so your data may be processed in other countries. Splito is never shared with advertisers or data brokers.

## How long it's kept

Your account and what you record are kept while you use Splito. Signed-out sessions are deleted after 30 days, sign-in challenges an hour after they expire, and bill-read, voice and reminder records after 48 hours. Server logs last 7 days, crash reports 30 days and backups 14 days.

Encrypted backups of the database are kept for 14 days so Splito can recover from a failure. Something you delete stays in those backups until they expire, and is never restored from them except to recover the whole service.

## Deleting your account

You can delete your account in the app, under Account › Delete account, or by emailing [support@niduslabs.dev](mailto:support@niduslabs.dev) from the address you sign in with ([how to delete your account](/splito/delete-account)). You need to be settled up with everyone first, so nobody is left with a balance that can't be settled.

Deleting removes your account, your email address, sign-in methods (revoking Splito's access to your Apple ID if you used Apple), passkeys, UPI ID, sessions and devices, expenses and payments nobody else could see (ones with only you, or only you and people you added by name), friends list and blocks, and your place in every group. It's removed from the live service straight away, and from backups within 14 days. Expenses and payments you shared with others stay in their records under the name you had (or the name a friend saved for you), with no link to an account or email address. Signing up again starts a new account with no history.

## Your choices and rights

- See and correct your details in the app (Account), or ask for a copy of your data.
- Turn notifications off in your phone's settings, or per friend in Splito.
- Block someone so they can't add you to expenses or groups.
- Delete your account, as above.

Depending on where you live (for example under India's Digital Personal Data Protection Act or the EU's GDPR) you may have further rights. Email [support@niduslabs.dev](mailto:support@niduslabs.dev) and you'll get a reply within 30 days.

Questions or complaints about your data go to Jatin, at [support@niduslabs.dev](mailto:support@niduslabs.dev). If you're not happy with the answer, you can complain to the Data Protection Board of India, or to the data protection authority where you live.

## Security

All connections use HTTPS. Sign-in uses Google, Apple and passkeys, so Splito stores no passwords, and session tokens are stored only as hashes.

## Children

Splito is for adults. It isn't meant for anyone under 18 and doesn't knowingly collect their information. If you think a child is using it, email [support@niduslabs.dev](mailto:support@niduslabs.dev) and the account will be deleted.

## Changes

If this policy changes in a way that matters, the app will tell you before it takes effect. The date at the top shows the latest version.
