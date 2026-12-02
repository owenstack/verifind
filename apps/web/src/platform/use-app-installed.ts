import { useEffect, useState } from "react";

// Display modes that mean the app is running installed (not in a browser tab).
const INSTALLED_DISPLAY_MODES = [
	"standalone",
	"fullscreen",
	"minimal-ui",
	"window-controls-overlay",
] as const;

interface InstalledRelatedApplication {
	id?: string;
	platform?: string;
	url?: string;
	version?: string;
}

type NavigatorWithInstallInfo = Navigator & {
	// iOS Safari sets this on navigator for installed home-screen apps.
	standalone?: boolean;
	// Chromium exposes installed related apps when the manifest lists them.
	getInstalledRelatedApps?: () => Promise<InstalledRelatedApplication[]>;
};

function readInstalledSync(): boolean {
	if (typeof window === "undefined" || typeof navigator === "undefined") {
		return false;
	}
	const nav = navigator as NavigatorWithInstallInfo;
	if (nav.standalone === true) {
		return true;
	}
	return INSTALLED_DISPLAY_MODES.some(
		(mode) => window.matchMedia(`(display-mode: ${mode})`).matches
	);
}

/**
 * Whether the app is installed on this device.
 *
 * `true` when running in an installed/standalone display mode, on iOS
 * home-screen apps, after an `appinstalled` event fires, or when
 * `navigator.getInstalledRelatedApps()` reports an installed copy. Reacts to
 * display-mode changes and `appinstalled` so callers stop rendering once the
 * app is installed. Requirement-wise: a signed-in user in a plain browser tab
 * counts as "not installed".
 */
export function useAppInstalled(): boolean {
	const [installed, setInstalled] = useState<boolean>(readInstalledSync);

	useEffect(() => {
		let cancelled = false;
		const update = () => {
			if (!cancelled) {
				setInstalled(readInstalledSync());
			}
		};

		// Re-check in case install state changed between render and effect.
		update();

		// Best-effort device-level check for an installed copy on this origin.
		const nav = navigator as NavigatorWithInstallInfo;
		if (typeof nav.getInstalledRelatedApps === "function") {
			nav
				.getInstalledRelatedApps()
				.then((apps) => {
					if (!cancelled && Array.isArray(apps) && apps.length > 0) {
						setInstalled(true);
					}
				})
				.catch(() => {
					// Unsupported or not permitted; rely on display-mode checks.
				});
		}

		const mediaLists = INSTALLED_DISPLAY_MODES.map((mode) =>
			window.matchMedia(`(display-mode: ${mode})`)
		);
		for (const media of mediaLists) {
			media.addEventListener("change", update);
		}

		function onAppInstalled() {
			if (!cancelled) {
				setInstalled(true);
			}
		}
		window.addEventListener("appinstalled", onAppInstalled);

		return () => {
			cancelled = true;
			for (const media of mediaLists) {
				media.removeEventListener("change", update);
			}
			window.removeEventListener("appinstalled", onAppInstalled);
		};
	}, []);

	return installed;
}
