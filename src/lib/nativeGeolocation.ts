// On iPhone the WebView's own navigator.geolocation asks a second time, as
// "localhost would like to use your current location". Swap in the native
// plugin underneath so every caller keeps the browser API and asks only once.
import { Capacitor } from "@capacitor/core";
import { Geolocation } from "@capacitor/geolocation";

if (Capacitor.getPlatform() === "ios") {
  const watches = new Map<number, Promise<string>>();
  let nextId = 1;
  const toError = (e: unknown) =>
    ({
      code: (e as { code?: string })?.code === "OS-PLUG-GLOC-0003" ? 1 : 2,
      PERMISSION_DENIED: 1,
      message: (e as Error)?.message ?? "Location unavailable",
    }) as GeolocationPositionError;

  const geolocation = {
    getCurrentPosition(ok: PositionCallback, fail?: PositionErrorCallback | null, options?: PositionOptions) {
      Geolocation.getCurrentPosition(options).then(
        (p) => ok(p as unknown as GeolocationPosition),
        (e) => fail?.(toError(e)),
      );
    },
    watchPosition(ok: PositionCallback, fail?: PositionErrorCallback | null, options?: PositionOptions) {
      const id = nextId++;
      const watch = Geolocation.watchPosition(options ?? {}, (p, e) => {
        if (p) ok(p as unknown as GeolocationPosition);
        else fail?.(toError(e));
      });
      watch.catch((e) => fail?.(toError(e)));
      watches.set(id, watch);
      return id;
    },
    clearWatch(id: number) {
      watches.get(id)?.then((callbackId) => Geolocation.clearWatch({ id: callbackId }), () => {});
      watches.delete(id);
    },
  };
  Object.defineProperty(navigator, "geolocation", { value: geolocation, configurable: true });
}
