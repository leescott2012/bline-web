import type { MouseEvent } from "react";
import { Browser } from "@capacitor/browser";
import { Capacitor } from "@capacitor/core";

/**
 * Preserve normal browser links on the web, but open external destinations in
 * the native SFSafariViewController on Capacitor so provider handoffs do not
 * depend on the WebView's target="_blank" behavior.
 */
export async function openExternalLink(event: MouseEvent<HTMLAnchorElement>, url: string) {
  if (!Capacitor.isNativePlatform()) return;
  event.preventDefault();
  await Browser.open({ url, toolbarColor: "#111116" });
}

// The public web address. location.href inside the native app is capacitor://,
// which nobody else can open.
export const WEB_URL = "https://bline.chamillioncollective.com";

/** Back to wherever you came from; `fallback` when this screen was opened directly. */
export function goBack(fallback: () => void) {
  if (window.history.length > 1) window.history.back();
  else fallback();
}
