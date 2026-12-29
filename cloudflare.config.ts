import { bindings, defineConfig, exports, triggers } from "cf/config";

export default defineConfig({
	// The Nidus Labs Cloudflare account, which also holds the niduslabs.dev zone.
	accountId: "16a3f923e905d6a0e1f7b289d1311519",
	worker: {
		name: "niduslabs-website",
		compatibilityDate: "2026-10-08",
		// Only the live releases pages (src/releases.js) and the Android join
		// page's API (src/android-join.js) run the Worker; every other path is a
		// static asset from public/, served without invoking it.
		entrypoint: "src/worker.js",
		workersDev: false,
		observability: {
			enabled: true,
		},
		assets: {
			htmlHandling: "drop-trailing-slash",
			notFoundHandling: "404-page",
			runWorkerFirst: [
				"/drop/releases",
				"/drop/releases/",
				"/pane/releases",
				"/pane/releases/",
				"/splito/releases",
				"/splito/releases/",
				"/api/android-join",
				"/api/android-join/*",
			],
		},
		// Reads Google Play's tester list once an hour, and renews the Google
		// sign-in every 10 minutes. src/worker.js tells them apart by schedule.
		triggers: [
			triggers.scheduled({ schedule: "17 * * * *" }),
			triggers.scheduled({ schedule: "*/10 * * * *" }),
		],
		// Holds the Google session and adds people one at a time (src/play-session.js).
		exports: {
			PlaySession: exports.durableObject({ storage: "sqlite" }),
		},
		domains: [
			"niduslabs.dev",
		],
		env: {
			// The deployed version's id keys the rendered-page cache, so a deploy
			// that changes the markup renders each page afresh.
			CF_VERSION_METADATA: bindings.versionMetadata(),
			ASSETS: bindings.assets(),
			// Joins per IP address.
			ANDROID_JOIN_LIMIT: bindings.rateLimit({
				namespace: "1001",
				simple: { limit: 5, period: 60 },
			}),
			// Emails Jatin when adding people stops. Email Routing is enough for this:
			// it only reaches addresses verified in the account.
			ANDROID_ALERT: bindings.sendEmail({
				allowedSenderAddresses: ["splito-alerts@niduslabs.dev"],
			}),
			// Where that email goes: a verified destination address.
			ANDROID_ALERT_TO: bindings.secret(),
			TURNSTILE_SECRET: bindings.secret(),
			// Encrypts the Google session: 32 random bytes in base64.
			ANDROID_SESSION_KEY: bindings.secret(),
			// Lets `play-session` load a session.
			ANDROID_SESSION_TOKEN: bindings.secret(),
			// Which Play Console list: developer/app/list, all numbers.
			ANDROID_PLAY_LIST: bindings.secret(),
		},
	},
});
