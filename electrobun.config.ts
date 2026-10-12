import type { ElectrobunConfig } from "electrobun";

export default {
	app: {
		name: "Hive",
		identifier: "dev.hive.app",
		version: "0.0.1",
	},
	build: {
		// Real Bun, not Cottontail. Cottontail 0.7.1's built-in "events" module
		// misses named exports like setMaxListeners, which crashes the Claude
		// Agent SDK. Bun has the full Node APIs the SDK needs.
		mainProcess: "bun",
		bun: {
			entrypoint: "src/bun/index.ts",
		},
		// Vite builds to dist/, we copy from there
		copy: {
			"dist/index.html": "views/mainview/index.html",
			"dist/assets": "views/mainview/assets",
			// The speech helper for dictation, built by scripts/build-dictation.sh
			"dist-native/hive-dictation": "native/hive-dictation",
			"dist-native/libhive-window-material.dylib": "native/libhive-window-material.dylib",
		},
		// Ignore Vite output in watch mode — HMR handles view rebuilds separately
		watchIgnore: ["dist/**"],
		mac: {
			bundleCEF: false,
			// Also writes NSMicrophoneUsageDescription, which the speech helper needs.
			entitlements: {
				"com.apple.security.device.microphone": "Hive listens while you hold the dictation key.",
			},
		},
		linux: {
			bundleCEF: false,
		},
		win: {
			bundleCEF: false,
		},
	},
} satisfies ElectrobunConfig;
