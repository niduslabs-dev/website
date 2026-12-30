import { defineWranglerConfig } from "wrangler/experimental-config";

export default defineWranglerConfig({
	// The built site (scripts/build.mjs): public/ with the legal pages added and
	// the CSS renamed by content hash. cf runs the build before it bundles, and
	// `cf dev` runs it again when public/, content/, scripts/ or tokens/ change.
	assetsDirectory: "./dist/public",
	build: {
		command: "node scripts/build.mjs",
		watchDir: ["public", "content", "scripts", "tokens"],
	},
});
