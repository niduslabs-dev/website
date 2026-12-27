# Device docs

Device lets a coding agent use an app on the iOS Simulator, an Android emulator or an Android phone. It reads the screen as text, taps, types and scrolls, and keeps agents from stepping on each other.

## Install

With Homebrew, on macOS or Linux:

```sh
brew install niduslabs-dev/tap/device
```

Or with the install script. It verifies the download and puts the latest release in `~/.local/bin`. Set `DEVICE_INSTALL_DIR` for another folder.

```sh
curl -fsSL https://niduslabs.dev/device/install | sh
```

Or by hand:

1. Download `device_<version>_<os>_<arch>.tar.gz` from the [latest release](https://github.com/niduslabs-dev/device/releases/latest). The system is `darwin` or `linux`, and the chip is `arm64` or `amd64`.
2. Check it against `checksums.txt`.
3. Put the `device` inside it on your PATH.

The macOS binaries are signed with a Developer ID and notarized. Check the install with `device --version`.

### Requirements

- macOS or Linux, on arm64 or amd64.
- **iOS:** a Mac with Xcode and a booted simulator. Developed on Xcode 27.3 and iOS 27.3.
- **Android:** `adb` on your PATH and a running emulator with Android 13 or newer. Tested on Android 13 and 16. On Linux, Device drives Android only.
- **Android phones, experimental:** Android 13 or newer, with USB debugging, or wireless debugging after `adb pair`. Tested on a Pixel 7a, not yet on an Android 13 phone. Some phones block Android's screen recorder, and `record` then needs [scrcpy](https://github.com/Genymobile/scrcpy) 2.5 or newer. [Setting a phone up](https://github.com/niduslabs-dev/device/blob/main/docs/android-phones.md)
- **A second adb server:** `device` runs your `adb`, so its settings apply. For a server on another port: `ANDROID_ADB_SERVER_PORT=5038 device use android:<serial> --as <name>`. Only `use` needs it.

### Teach your agent

A skill teaches your agent the loop: reserve, act, read the change, release. It works with agents that read skills from `~/.agents/skills`.

```sh
npx skills add niduslabs-dev/skills -g -s device
```

### Update

- `device update` installs the latest release. `device update 0.1.0` installs that version.
- A copy from Homebrew is left alone. Run `brew upgrade device` instead.
- The checksum is verified and the new binary is run before the old one is replaced. Open sessions keep their old version until `done`.
- It never updates by itself. Plain `device` mentions a newer release, checking at most once a day.

## Quickstart

Boot a simulator or emulator, then:

```sh
id=$(device use ios --as "my agent")    # reserve it, get a session id
device $id open com.apple.Preferences   # open an app, print its screen
device $id tap e7 --expect About        # tap a ref, wait for the next screen
device $id done                         # release it
```

- `use android --as <name>` does the same for the emulator.
- Every element on screen has a ref like `e7`. Tap, type and scroll by ref.
- `--expect <label>` waits until that label shows up, so the next call starts on the new screen.
- The id is the session. It works from any shell or folder.

## Commands

`<id>` is the session id that `device use` printed.

### Reserve and release

#### `device`

Shows who has what.

#### `device use ios|android --as <name> [--keep <duration>] [--wait <duration>]`

Reserves a device and prints a short id once it's ready. If several are running, it lists them: pass `ios:<udid>` or `android:<serial>`. If the device is taken it exits with code 3 and says by whom, for how long and when they last acted.

A session ends after 10 minutes with no calls. `--keep 30m` makes that longer, up to `1h`, for an agent that drives the device with its own touch tool in between. Every call starts it again.

While someone waits for the device with `--wait`, a session with no call for 2 minutes ends, even with a longer `--keep`. It has at least 30 seconds from when they start to wait. A call in progress is never cut off, and a running recording counts as activity for its first 3 minutes. Each call says on stderr when others are waiting. If you lose the device, the next call fails with `session_expired` and says how to queue again.

`--wait 30m` waits in line for a taken device, up to `1h`, and reserves it when it's your turn. First come, first served. While waiting, stderr says who holds the device and your place in line, and stdout stays empty until the id. If the time runs out it exits with code 3 and reserves nothing. While others wait, a `use` without `--wait` is refused, and plain `device` lists them. Versions before 0.13.0 don't see the line and can skip it.

#### `device <id> done`

Releases the device.

### Open apps

#### `device <id> open <app or link>`

Takes a bundle id, a package name, or a link with a scheme such as `myapp://settings`. On iOS a link opens in the one installed app that declares its scheme, and `http` links open in Safari.

The screen is printed once the app's own UI is up, not the home screen, a splash or a loading screen with nothing to tap. A freshly started app has to hold still for 0.6 seconds first. Expo's development launcher counts as loading, for up to 10 seconds. After 15 seconds what's there is printed, with a line saying the app may still be loading.

A link can make a running app reload. On Android the new screen is printed. On iOS the app can keep its old screen for some seconds, so the output says when the screen is the same as before the link. To start fresh, use `relaunch` with the link.

#### `device <id> relaunch [app or link]`

Stops and starts the app opened in this session, or the one named, and prints the screen.

With a link, it stops the app opened in this session and starts it with the link, in one call. Nothing is sent if no app is open or the link belongs to another app.

#### `device <id> stop [app]`

Closes the opened app, or the one named, without starting it again. Its data stays. Use `open` before reading or tapping again.

#### `device <id> install <path>`

Installs a `.app` built for the simulator, or an `.apk`. An app that is already there is replaced and keeps its data. A build that doesn't fit, or an APK signed with another key, is refused with the reason. It never uninstalls anything.

### Act

#### `device <id> tap <ref> [--expect <label>] [--frames] [--trace <file>]`

Taps once. With `--expect` it waits for that exact label, which must not be on screen yet. If another control or the keyboard covers the ref, it taps a clear part of it, or sends nothing and says what is on top.

`--frames` and `--trace` measure the opened app on Android. After the tap nothing reads the screen for 1.8 seconds, so reading doesn't slow the app down. `--expect` is checked after that.

- `--frames` prints how many frames were drawn, how many were late, and the longest one with when it came. That one counts from when it was due, so it includes the wait for a busy app and can be longer than in Perfetto. If the app was busy for 2 ms or more before starting on it, the line says for how long (`longest_wait_ms` in `--json`). A frame is late when it misses the deadline Android gave it. Frames that were left out or lost are listed. A freeze between two frames isn't counted as a slow frame.
- `--trace <file>` saves a [Perfetto](https://ui.perfetto.dev) trace of the tap. If the trace can't start, no tap is sent.

#### `device <id> taps <ref or label>... [--gap <duration>] [--expect <label>]`

Taps several controls quickly, with no read in between. Use it for keypads, steppers and anything that needs fast taps.

```sh
device $id taps 4 5 0 + 1 2 0         # by label
device $id taps e12 e15 Delete:x5     # tap Delete 5 times
device $id taps 4 5 0 Delete:800ms 7  # hold Delete for 800 ms
```

- **Targets:** a ref, or a control's exact label, with the same capitals. A label that fits two controls is refused, so use a ref there. A hold is `100ms` to `10s`.
- **`--gap`** is the time from the start of one tap to the start of the next: `30ms` to `300ms`, `100ms` by default.
- **Limits:** 50 taps and 10 seconds in one call, counting one gap after each hold and gaps as iOS rounds them up.
- **`--expect`** waits for a label after the last tap, as with `tap`.

Every target is checked first, with the same covering check as `tap`. If one is wrong, nothing is sent. The screen is printed once, at the end, under a line with the gap that was really measured:

```text
7 taps, gap 100 ms asked, 100 ms measured
```

If the gap couldn't be measured, the line says `not measured`.

- **On iOS** it works only in portrait. In landscape nothing is sent, so use `tap`. The gap is rounded up to whole frames of 1/60 second, so `30ms` comes out at about 33 ms and `60ms` at about 67 ms. The tap after a hold comes at once. A run can't be stopped once it is sent. If the keypad closes partway, the remaining taps press whatever is there, and a note says so.
- **On Android** the tap after a hold comes one gap after the finger lifts. If the keys move, change or go away, the run stops and says after which tap. A key that opens another page of the keyboard ends the run too. The last taps sent may have landed on what replaced the keys.
- **Android's software keyboard:** `taps` finds its keys by label, and one run can mix them with the app's own buttons. `see` doesn't list the keys.
- **When Android's keyboard is up but hides its keys,** they are sent as key presses, and the output says `sent as key presses, not touches`. This works for single characters and Delete, without holds. To get Gboard's full keyboard on an emulator, turn off **Use stylus to write in text fields** in Gboard's settings, under **Write in text fields**.

#### `device <id> type <ref> <text>`

Replaces a field's text. A ref that is a button inside a field, such as iOS's "Clear text", sends nothing. Put `--` before text that starts with `--`.

#### `device <id> hold <ref>`

Long-presses, with the same covering check as `tap`.

#### `device <id> scroll up|down`

Scrolls the screen. With the software keyboard up, `scroll` and `swipe` stay above it. If there is too little room, nothing is sent: run `hide-keyboard` first.

#### `device <id> swipe left|right|up|down [<ref>]`

Swipes from the ref, or across the middle of the screen. The direction is the finger's: `swipe down` pulls to refresh or closes a sheet. An unchanged screen is watched for a second after it, so use `wait` for slower data. On Android, a list that doesn't scroll sideways takes a swipe as a tap on its row. When a swipe or scroll opens a new screen of the same app, the output starts with a line that says so. A screen opened inside the same window, as in most React Native apps, isn't caught.

#### `device <id> back`

Goes back. On iOS it needs a single Back button.

#### `device <id> home`

Presses Home and prints the home screen. On iOS, `tap`, `taps`, `hold` and `type` are refused there, since Device can't follow an app opened from an icon. Use `open` to start one.

#### `device <id> set appearance light|dark`

Switches the whole device to light or dark mode. Colours don't show in the printed screen, so take a `shot`.

#### `device <id> set text-size small|normal|large|accessibility`

Changes the text size of the whole device. `normal` is the default, and `accessibility` is about twice that.

`done` puts both settings back to what they were, and so does an expired session. After a killed session the next `use` does it.

#### `device <id> hide-keyboard`

Closes the software keyboard and prints the screen. It doesn't press Return or go back. With no keyboard up it says so and sends nothing.

On iOS it first closes the field's edit menu if that is open, and the keyboard then stays away while that field keeps the focus. It comes back for another field, on the same screen or a new one, and for the next `type`.

### Read

#### `device <id> see`

Reads the screen again and prints all of it.

#### `device <id> wait <label> [--gone] [--contains] [--value <value>] [--timeout <seconds>]`

Waits until that exact label is on screen, then prints the screen or what changed. The default is 10 seconds and the most is 60. On a timeout it exits non-zero, says what was there instead, and prints the last screen. It sends no input.

- `--gone` waits until nothing has this label. An unreadable screen, a system dialog or another app in front doesn't count. It passes at once if the label was never there.
- `--contains` waits for a label or value with this text in it. It works with `--gone` too.
- `--value "₹570"` waits until the element with this label has exactly this value. A switch is `on` or `off`. It can't be combined with the other two.

Capitals matter. A no-break space counts as a space. On Android, some apps put the value in the label, so use `--contains` there. A switch printed with an `#id` can't be found by its row's name.

#### `device <id> shot [path]`

Saves a PNG and prints its path. Without a path it goes in the temp folder.

#### `device <id> record start`

Records the screen and prints where the video will be. `record stop [path]` ends it and prints the mp4's path. `done` and idle expiry finish a running recording too.

Android 13 can limit a recording to 3 minutes. `record start` says so, and `record stop` says when a recording ended by itself.

### Debug

#### `device <id> logs [--last <duration>]`

Prints what the opened app logged in the last minute, or in `30s` to `1h`. At most the newest 200 lines. On iOS, lines from Apple's frameworks are left out.

#### `device <id> perf`

Prints the opened app's CPU over one second and its memory. On Android it adds frames drawn and how many were janky. For one slow moment after a tap, use `tap --frames`: `perf` averages it away. The simulator doesn't report frames.

#### `device <id> react [filter]`

Prints the opened app's mounted React components with their props and state hooks. It needs a React Native dev build loaded from Metro on port 8081, or `--port <n>`. At most 300 components, and it only reads.

Values under names like token, secret, password, authorization or cookie, and long opaque strings, print as `[redacted]`. A short secret under an ordinary name is still printed.

### Run a whole check

#### `device <id> run <file>`

Runs many steps in one call, with no pause between them. Write one command on each line, without `device <id>`:

```text
# Add an expense
open myapp://home
tap "Add expense"
taps 4 5 0
type "Description" "Dinner"
tap "Save"
wait "Expense added"
shot expense.png
```

- `tap`, `hold` and `type` take a control's exact label here, not a ref, because refs change between runs.
- `tap "Krrish" --contains` is for the one control with this text in its label. Use it when part of the label changes, such as an amount. `hold` takes it too. If two controls have the text, the run stops with nothing sent and names them. It looks at labels only, and leaves out password fields, the keyboard and system dialogs.
- `type "0" "250" --beside "Vikram"` is for the one control with this label that has exactly this text in its row. `tap` and `hold` take it too, also together with `--contains`. It is checked even when only one control has the label. If none or several fit, nothing is sent and the message lists the texts to choose from.
- Each step waits up to 10 seconds for its control, and acts once it is there, still and not covered. Two controls with the same label stop the run, unless `--beside` picks one.
- The whole file is checked first. Mistakes are listed with their line numbers, and then nothing is sent.
- It stops at the first step that fails and prints the line, the reason and the screen. If all goes well, it prints the time of each step and the last screen.
- Lines that start with `#` are comments. `run -` reads the steps from standard input. The limits are 200 steps and 10 minutes.
- It takes `open`, `relaunch`, `stop`, `tap`, `taps`, `hold`, `type`, `scroll`, `swipe`, `back`, `home`, `hide-keyboard`, `wait`, `shot` and `set`.

After an action that takes time, `wait` for something only the new screen has. If a slow app shows a spinner over the old form, the run can't tell that it is still the old one. After typing on Android, use `hide-keyboard` before tapping a control whose name the keyboard may suggest.

### Look back

#### `device trail`

Lists the sessions of the last 3 days, newest first. `device trail <n>` shows one step by step: the command, what it touched, how long it took and what changed. `device trail <n> <step>` shows one step with the screens before and after it.

It is on for simulators and emulators, and off for phones until you run `device trail on android:<serial>`. `device trail off` turns it off everywhere and deletes nothing.

- The files stay on your computer, readable only by you. They go after 3 days, or sooner if they pass 200 MB in all.
- Never saved: session ids, the text you give to `type`, password fields, keyboard keys, link queries, and what `logs` and `react` print.
- Text typed into an ordinary field can show on a saved screen. A secret in a link's path is saved. An app that swaps in a new field to show a password can get past the filter.

## Reading the screen

A screen is one element per line: a ref, a role and a label. A field's text and a toggle's state follow. A password field prints one dot per character. After a "Show password" button is tapped, the page shows the password as ordinary text, and so does Device. A text field goes by its accessibility label, or by its placeholder if it has none.

```text
e4   button  "Add to Home Screen"  selected
e5   button  "App Library Only"
e7   switch  "Show in App Library"  = "off"
```

The chosen one of several, such as the open tab, a checkmarked row or a picked chip, ends in `selected`.

### Changes

After an action on the same screen, only what changed is printed: `+` new, `-` gone, `~` changed, then how many didn't.

```text
~ e12  switch  "Notifications"  on → off
+ e41  text  "You won't get reminders"
  38 unchanged
```

- If nothing readable changed, that is one line: `no change`. State the accessibility tree doesn't carry, such as a colour, doesn't show up. Take a `shot` when that matters.
- If elements only moved, the count says so: `moved, 38 unchanged`.
- The whole screen is printed after `open`, `relaunch` and `see`, when a system dialog came or went, and when listing the changes would be longer.

### Refs

- An element keeps its ref for as long as it is certainly the same element, so a ref that isn't mentioned still works.
- Refs stay the same while you type and while the keyboard opens, closes or changes.
- `see` also lists rows that are off screen. A tap on a row that its list cuts off goes to the part that shows. If too little shows, nothing is sent, and the message says which way to scroll.
- When in doubt, such as a reused list row, it gets a new number. A number is never reused.
- A ref that is no longer on screen sends nothing.
- When two elements would print the same line, each gets the first nearby text that tells them apart: `e4  button  "Open Coffee"  ("$4.50")`.

### System dialogs

A permission prompt or Android's "keeps stopping" starts with a `system-dialog` line, followed by its text and buttons. Answer it by tapping a button's ref. If the dialog appeared or went away after the last printed screen, a tap sends nothing and says so.

### JSON

`--json` always prints every element with its frame, in points on iOS and pixels on Android. It adds `changes` when the text output would list changes. A selected element has `"selected": true`. `taps` adds `taps`, with the asked and measured gap. `tap --frames` adds `frames` and `tap --trace` adds `trace`. Errors come as `{"error":{"code":"…","message":"…"}}`.

### Error codes

| Code | What it means |
| --- | --- |
| `stale_ref` | The ref is gone. Run `see`. |
| `expect_already_visible` | The label was on screen before the tap or taps. Nothing was sent. |
| `expect_not_seen` | The tap or taps were sent and the label never appeared. |
| `wait_timeout` | The check didn't come true in time, or with `use --wait` the device did not come free. |
| `password_field` | `wait --value` was asked about a password field. Its value is never compared. |
| `install_failed` | The build was refused and nothing was installed. |
| `not_sent` | The action was refused before it reached the device. |
| `not_restored` | The device was released, but a setting could not be put back. The next `use` tries again. |
| `not_typed` | The field got the focus, but then it changed or the app stopped answering. No text was typed. Run `see`, then type again. |
| `outcome_unknown` | The action may or may not have arrived. Run `see` before retrying. On iOS it can take up to a minute, and it says what became of the action. If it says the runner stopped, run `done`, reserve again, then check the screen. |
| `screen_unread` | The action was sent and the new screen couldn't be read. |
| `backend_stopped` | Run `done` and reserve again. |
| `unsupported` | The platform can't do this yet. Nothing was sent. |
| `call_running` | Another call in this session hasn't finished. Nothing was sent. |
| `session_outdated` | Another version of Device started the session. Run `done` and reserve again. |
| `session_expired`, `session_done`, `session_stopped`, `unknown_session` | The id can't be used. Nothing was sent. |

## Sessions

- Only the session that holds a device can act on it. Anyone else is told who has it, for how long and when they last acted.
- The id is also the credential. Keep it to yourself and pass it to each call.
- A session ends with `done`, or after 10 minutes with no calls, or as long as `--keep` said. While someone waits for the device, 2 minutes with no calls ends it.
- If a session's process is killed, the next `use` waits for its cleanup and takes over.
- After `done`, the iOS runner is kept for 2 minutes, so the next `use ios` is ready in about 0.15 s instead of 2.4 s. The simulator is free meanwhile.
- A reservation is a promise between Device users. It doesn't block tools such as `adb` or `xcrun simctl`.
- On Linux, sessions are kept in `$XDG_STATE_HOME/nidus-device`, or `~/.local/state/nidus-device`.

## Speed

Medians of 20 runs in Settings, process start included, on a MacBook Pro (Mac15,6, macOS 27.3) with Device 0.5.0. Every tap counted only when the expected label appeared in a fresh read.

| | Android emulator | iPhone simulator |
| --- | --- | --- |
| `tap --expect` | 0.55 s | 0.94 s |
| `tap --expect`, slowest | 0.75 s | 1.57 s |
| `see` | 0.07 s | 0.13 s |
| `use`, first time (median of 5) | 0.26 s | 2.4 s |

A switch tap on iOS prints 64 bytes instead of the whole screen's 903. The method and every number are in [measurements](https://github.com/niduslabs-dev/device/blob/main/docs/measurements.md).

## Limits

- **iPhones aren't supported.** Android phones are, as an experiment. While a phone's screen is off or it's locked, nothing is read or sent.
- **One tool at a time on Android.** A session holds the emulator's one UiAutomation connection. `uiautomator dump`, Maestro and Appium can't read it until `done`, and a session can't start while one of them is connected.
- **The keyboard is one line,** such as `keyboard: letters` (`keyboard: up` on Android), plus return, done, next and delete on iOS. `taps` finds every key by its label. `--json` lists all of them on iOS. Android leaves out elements that are wholly under the keyboard.
- **Covered refs:** a view on top that isn't a control isn't detected.
- **Typing:** iOS replaces text with Select All and Delete. Android gives the field the focus and sets the text through accessibility. The keyboard comes up only if the app opens it. If no field has the focus and another text field comes first on the screen, only the text is set: tap the field first if you need what the app shows on focus.
- **System dialogs** can take a second or two to appear, after the tap's screen is printed. Use `tap --expect`, `wait` or `see`.
- **Android transitions:** after `--expect` the screen can include elements that are still animating out. iOS waits for the animation to end.

## FAQ

### Does it work with any app?

Yes. It reads the accessibility tree, so it works with native, React Native, Flutter and web views as far as they expose labels. `react` needs a React Native dev build.

### Can two agents share one simulator?

No. That is the point. The second one is told who has it and can wait or pick another device.

### What if an agent crashes?

The session expires after 10 minutes with no calls, or up to an hour with `--keep`, and after 2 minutes while someone waits for the device. If its process was killed, the next `use` takes over after the cleanup.

### Does it send anything anywhere?

No telemetry. Plain `device` checks GitHub for a newer release at most once a day, and `device update` downloads one when you run it.

### Why a CLI and not an MCP server?

There is nothing to run or configure. Any agent that can run a shell command can use it, and each call's output is the context the agent needs.
