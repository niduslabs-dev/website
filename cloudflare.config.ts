import { bindings, defineConfig } from "cf/config";

export default defineConfig({
	// The Nidus Labs Cloudflare account, which also holds the niduslabs.dev zone.
	accountId: "16a3f923e905d6a0e1f7b289d1311519",
	worker: {
		name: "niduslabs-website",
		compatibilityDate: "2026-10-08",
		// Only the live releases pages run the Worker (src/releases.js); every
		// other path is a static asset from public/, served without invoking it.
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
			],
		},
		domains: [
			"niduslabs.dev",
		],
		env: {
			// The deployed version's id keys the rendered-page cache, so a deploy
			// that changes the markup renders each page afresh.
			CF_VERSION_METADATA: bindings.versionMetadata(),
			ASSETS: bindings.assets(),
		},
	},
});
