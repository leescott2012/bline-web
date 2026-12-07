import UIKit
import Capacitor
import MapKit

@UIApplicationMain
class AppDelegate: UIResponder, UIApplicationDelegate {

    var window: UIWindow?

    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        // Override point for customization after application launch.
        return true
    }

    func applicationWillResignActive(_ application: UIApplication) {
        // Sent when the application is about to move from active to inactive state. This can occur for certain types of temporary interruptions (such as an incoming phone call or SMS message) or when the user quits the application and it begins the transition to the background state.
        // Use this method to pause ongoing tasks, disable timers, and invalidate graphics rendering callbacks. Games should use this method to pause the game.
    }

    func applicationDidEnterBackground(_ application: UIApplication) {
        // Use this method to release shared resources, save user data, invalidate timers, and store enough application state information to restore your application to its current state in case it is terminated later.
        // If your application supports background execution, this method is called instead of applicationWillTerminate: when the user quits.
    }

    func applicationWillEnterForeground(_ application: UIApplication) {
        // Called as part of the transition from the background to the active state; here you can undo many of the changes made on entering the background.
    }

    func applicationDidBecomeActive(_ application: UIApplication) {
        // Restart any tasks that were paused (or not yet started) while the application was inactive. If the application was previously in the background, optionally refresh the user interface.
    }

    func applicationWillTerminate(_ application: UIApplication) {
        // Called when the application is about to terminate. Save data if appropriate. See also applicationDidEnterBackground:.
    }

    func application(_ app: UIApplication, open url: URL, options: [UIApplication.OpenURLOptionsKey: Any] = [:]) -> Bool {
        // Called when the app was launched with a url. Feel free to add additional processing here,
        // but if you want the App API to support tracking app url opens, make sure to keep this call
        return ApplicationDelegateProxy.shared.application(app, open: url, options: options)
    }

    func application(_ application: UIApplication, continue userActivity: NSUserActivity, restorationHandler: @escaping ([UIUserActivityRestoring]?) -> Void) -> Bool {
        // Called when the app was launched with an activity, including Universal Links.
        // Feel free to add additional processing here, but if you want the App API to support
        // tracking app url opens, make sure to keep this call
        return ApplicationDelegateProxy.shared.application(application, continue: userActivity, restorationHandler: restorationHandler)
    }

}

// Native Apple Maps + Look Around (MapKit is free with the developer account).
// Lives in this file so the Xcode project doesn't need editing.
class BLineViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(AppleMapPlugin())
    }
}

@objc(AppleMapPlugin)
public class AppleMapPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "AppleMapPlugin"
    public let jsName = "AppleMap"
    public let pluginMethods: [CAPPluginMethod] = [CAPPluginMethod(name: "open", returnType: CAPPluginReturnPromise),
                                                  CAPPluginMethod(name: "route", returnType: CAPPluginReturnPromise),
                                                  CAPPluginMethod(name: "nav", returnType: CAPPluginReturnPromise),
                                                  CAPPluginMethod(name: "navEnd", returnType: CAPPluginReturnPromise)]

    // Walking navigation: Apple's 3D map slid in behind the (see-through) web
    // page, so the turn cards, voice and rerouting stay in the web code.
    // ponytail: the web page takes all touches, so this map only follows the
    // walker; forward touches to it if panning is wanted.
    private var navMap: MKMapView?
    private var navHeading: CLLocationDirection = 0

    @objc func nav(_ call: CAPPluginCall) {
        func coordinate(_ p: [NSNumber]) -> CLLocationCoordinate2D? {
            p.count == 2 ? CLLocationCoordinate2D(latitude: p[1].doubleValue, longitude: p[0].doubleValue) : nil
        }
        guard let center = (call.getArray("center") as? [NSNumber]).flatMap(coordinate) else { return call.reject("center is required") }
        let line = (call.getArray("route") as? [[NSNumber]])?.compactMap(coordinate)
        let heading = call.getDouble("heading")
        DispatchQueue.main.async {
            guard let web = self.bridge?.webView else { return call.reject("No web view") }
            let map = self.navMap ?? {
                let m = MKMapView(frame: web.bounds)
                m.autoresizingMask = [.flexibleWidth, .flexibleHeight]
                m.delegate = self
                m.showsUserLocation = true
                m.showsBuildings = true
                m.showsCompass = false
                if #available(iOS 16.0, *) { m.preferredConfiguration = MKStandardMapConfiguration(elevationStyle: .realistic) }
                // Keeps the walker below the middle, clear of both cards.
                m.layoutMargins = UIEdgeInsets(top: 330, left: 12, bottom: 150, right: 12)
                web.isOpaque = false
                web.backgroundColor = .clear
                web.scrollView.backgroundColor = .clear
                web.scrollView.insertSubview(m, at: 0)
                self.navMap = m
                return m
            }()
            if let line = line, let end = line.last {
                map.removeOverlays(map.overlays)
                map.removeAnnotations(map.annotations.filter { $0 is MKPointAnnotation })
                map.addOverlay(MKPolyline(coordinates: line, count: line.count), level: .aboveLabels)
                let pin = MKPointAnnotation()
                pin.coordinate = end
                map.addAnnotation(pin)
            }
            if let heading = heading { self.navHeading = heading }
            map.setCamera(MKMapCamera(lookingAtCenter: center, fromDistance: 420, pitch: 60, heading: self.navHeading), animated: line == nil)
            call.resolve()
        }
    }

    @objc func navEnd(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.navMap?.removeFromSuperview()
            self.navMap = nil
            self.bridge?.webView?.isOpaque = true
            call.resolve()
        }
    }

    // Apple walking directions, returned in the same GeoJSON shape as /api/route
    // so the web side has one parser.
    @objc func route(_ call: CAPPluginCall) {
        func item(_ key: String) -> MKMapItem? {
            guard let p = call.getArray(key) as? [NSNumber], p.count == 2 else { return nil }
            return MKMapItem(placemark: MKPlacemark(coordinate: CLLocationCoordinate2D(latitude: p[1].doubleValue, longitude: p[0].doubleValue)))
        }
        guard let from = item("from"), let to = item("to") else { return call.reject("from and to are required") }
        let request = MKDirections.Request()
        request.source = from
        request.destination = to
        request.transportType = .walking
        MKDirections(request: request).calculate { response, error in
            guard let route = response?.routes.first else { return call.reject(error?.localizedDescription ?? "No route") }
            let line = route.polyline
            let coordinates = (0..<line.pointCount).map { i -> [Double] in
                let c = line.points()[i].coordinate
                return [c.longitude, c.latitude]
            }
            // Apple puts a step's turn at the END of its distance; ORS at the start.
            let steps: [[String: Any]] = route.steps.enumerated().map { i, step in
                let last = i == route.steps.count - 1
                let text = step.instructions
                let type = last ? 10 : text.contains("left") ? 0 : text.contains("right") ? 1 : 6
                let name = text.range(of: " onto ").map { String(text[$0.upperBound...]) } ?? "-"
                return ["instruction": text, "type": type, "name": name,
                        "distance": last ? 0 : route.steps[i + 1].distance]
            }
            call.resolve(["features": [[
                "geometry": ["coordinates": coordinates],
                "properties": ["segments": [["distance": route.distance, "duration": route.expectedTravelTime, "steps": steps]]],
            ]]])
        }
    }

    @objc func open(_ call: CAPPluginCall) {
        let pins: [MKPointAnnotation] = (call.getArray("spots") as? [[String: Any]] ?? []).compactMap { spot in
            guard let lat = (spot["lat"] as? NSNumber)?.doubleValue,
                  let lng = (spot["lng"] as? NSNumber)?.doubleValue else { return nil }
            let pin = MKPointAnnotation()
            pin.coordinate = CLLocationCoordinate2D(latitude: lat, longitude: lng)
            pin.title = spot["name"] as? String
            pin.subtitle = spot["category"] as? String
            return pin
        }
        // Optional: open zoomed on one place with its Look Around already showing.
        let focus = (call.getObject("focus")).flatMap { f -> CLLocationCoordinate2D? in
            guard let lat = (f["lat"] as? NSNumber)?.doubleValue, let lng = (f["lng"] as? NSNumber)?.doubleValue else { return nil }
            return CLLocationCoordinate2D(latitude: lat, longitude: lng)
        }
        DispatchQueue.main.async {
            let map = AppleMapViewController(pins: pins, focus: focus)
            map.modalPresentationStyle = .fullScreen
            self.bridge?.viewController?.present(map, animated: true)
            call.resolve()
        }
    }
}

extension AppleMapPlugin: MKMapViewDelegate {
    public func mapView(_ mapView: MKMapView, rendererFor overlay: MKOverlay) -> MKOverlayRenderer {
        guard let line = overlay as? MKPolyline else { return MKOverlayRenderer(overlay: overlay) }
        let r = MKPolylineRenderer(polyline: line)
        r.strokeColor = .systemBlue
        r.lineWidth = 9
        return r
    }
}

final class AppleMapViewController: UIViewController, MKMapViewDelegate, UIGestureRecognizerDelegate {
    private let map = MKMapView()
    private let pins: [MKPointAnnotation]
    private let location = CLLocationManager()
    private let picked = MKPointAnnotation()
    private let hint = UILabel()
    private var preview: UIViewController?
    private var lookup: Task<Void, Never>?
    private let focus: CLLocationCoordinate2D?

    init(pins: [MKPointAnnotation], focus: CLLocationCoordinate2D? = nil) {
        self.pins = pins
        self.focus = focus
        super.init(nibName: nil, bundle: nil)
    }
    required init?(coder: NSCoder) { fatalError("not used") }

    override func viewDidLoad() {
        super.viewDidLoad()
        overrideUserInterfaceStyle = .dark
        map.frame = view.bounds
        map.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        map.delegate = self
        map.showsUserLocation = true
        // Eastside Trail behind Ponce City Market.
        map.region = MKCoordinateRegion(center: CLLocationCoordinate2D(latitude: 33.7719, longitude: -84.3648),
                                        latitudinalMeters: 1800, longitudinalMeters: 1800)
        map.addAnnotations(pins)
        view.addSubview(map)
        location.requestWhenInUseAuthorization()

        let close = button(nil, "xmark") { [weak self] in self?.dismiss(animated: true) }
        close.accessibilityLabel = "Close"
        let style = button("Satellite", "square.2.layers.3d") { [weak self] in
            guard let map = self?.map else { return }
            map.mapType = map.mapType == .standard ? .hybridFlyover : .standard
        }
        let bar = UIStackView(arrangedSubviews: [close, style])
        bar.spacing = 8
        bar.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(bar)

        let me = MKUserTrackingButton(mapView: map)
        me.backgroundColor = UIColor(white: 0.07, alpha: 0.92)
        me.layer.cornerRadius = 10
        me.tintColor = .white
        me.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(me)

        NSLayoutConstraint.activate([
            bar.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            bar.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor, constant: 8),
            me.trailingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.trailingAnchor, constant: -12),
            me.bottomAnchor.constraint(equalTo: view.safeAreaLayoutGuide.bottomAnchor, constant: -32),
        ])

        // Look Around, Apple Maps style: tap any street and the preview follows.
        if #available(iOS 16.0, *) {
            let tap = UITapGestureRecognizer(target: self, action: #selector(tapped(_:)))
            tap.delegate = self
            map.addGestureRecognizer(tap)

            hint.text = "  Tap any street to look there  "
            hint.font = .preferredFont(forTextStyle: .footnote)
            hint.textColor = .white
            hint.backgroundColor = UIColor(white: 0.07, alpha: 0.92)
            hint.textAlignment = .center
            hint.layer.cornerRadius = 14
            hint.clipsToBounds = true
            hint.translatesAutoresizingMaskIntoConstraints = false
            view.addSubview(hint)

            let look = MKLookAroundViewController()
            addChild(look)
            look.view.layer.cornerRadius = 16
            look.view.clipsToBounds = true
            look.view.isHidden = true
            look.view.translatesAutoresizingMaskIntoConstraints = false
            view.addSubview(look.view)
            look.didMove(toParent: self)
            preview = look

            NSLayoutConstraint.activate([
                look.view.topAnchor.constraint(equalTo: bar.bottomAnchor, constant: 10),
                look.view.leadingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.leadingAnchor, constant: 12),
                look.view.trailingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.trailingAnchor, constant: -12),
                look.view.heightAnchor.constraint(equalToConstant: 220),
                hint.centerXAnchor.constraint(equalTo: view.centerXAnchor),
                hint.bottomAnchor.constraint(equalTo: view.safeAreaLayoutGuide.bottomAnchor, constant: -32),
                hint.heightAnchor.constraint(equalToConstant: 28),
            ])
            if let focus = focus {
                map.region = MKCoordinateRegion(center: focus, latitudinalMeters: 350, longitudinalMeters: 350)
                lookAround(at: focus)
            }
        }
    }

    // Taps on a pin are left to the pin (didSelect below).
    func gestureRecognizer(_ g: UIGestureRecognizer, shouldReceive touch: UITouch) -> Bool {
        var v = touch.view
        while let current = v {
            if current is MKAnnotationView { return false }
            v = current.superview
        }
        return true
    }

    @objc private func tapped(_ g: UITapGestureRecognizer) {
        let coordinate = map.convert(g.location(in: map), toCoordinateFrom: map)
        picked.coordinate = coordinate
        picked.title = "Looking here"
        if !map.annotations.contains(where: { $0 === picked }) { map.addAnnotation(picked) }
        if #available(iOS 16.0, *) { lookAround(at: coordinate) }
    }

    func mapView(_ mapView: MKMapView, didSelect view: MKAnnotationView) {
        if #available(iOS 16.0, *), let pin = view.annotation, pin is MKPointAnnotation {
            lookAround(at: pin.coordinate)
        }
    }

    private func button(_ title: String?, _ icon: String, _ action: @escaping () -> Void) -> UIButton {
        let b = UIButton(type: .system, primaryAction: UIAction { _ in action() })
        var c = UIButton.Configuration.filled()
        c.baseBackgroundColor = UIColor(white: 0.07, alpha: 0.92)
        // Apple's own glass pill where the phone has it (iOS 26+).
        if #available(iOS 26.0, *) { c = .glass() }
        c.title = title
        c.image = UIImage(systemName: icon)
        c.imagePadding = 6
        c.preferredSymbolConfigurationForImage = UIImage.SymbolConfiguration(scale: .medium)
        c.cornerStyle = .capsule
        c.baseForegroundColor = .white
        b.configuration = c
        return b
    }

    func mapView(_ mapView: MKMapView, viewFor annotation: MKAnnotation) -> MKAnnotationView? {
        guard annotation is MKPointAnnotation else { return nil }
        let view = MKMarkerAnnotationView(annotation: annotation, reuseIdentifier: nil)
        view.canShowCallout = true
        return view
    }

    @available(iOS 16.0, *)
    private func lookAround(at coordinate: CLLocationCoordinate2D) {
        lookup?.cancel()
        lookup = Task { @MainActor in
            // Spot pins sit inside buildings, where Apple has no imagery, so
            // walk outward to the nearest street that has some (40 m, then 90 m).
            var scene = try? await MKLookAroundSceneRequest(coordinate: coordinate).scene
            outer: for meters in [40.0, 90.0] where scene == nil {
                for step in 0..<8 {
                    if Task.isCancelled { return }
                    let angle = Double(step) * .pi / 4
                    let probe = CLLocationCoordinate2D(
                        latitude: coordinate.latitude + meters * cos(angle) / 111_000,
                        longitude: coordinate.longitude + meters * sin(angle) / (111_000 * cos(coordinate.latitude * .pi / 180)))
                    scene = try? await MKLookAroundSceneRequest(coordinate: probe).scene
                    if scene != nil { break outer }
                }
            }
            guard !Task.isCancelled, let look = preview as? MKLookAroundViewController else { return }
            look.scene = scene
            look.view.isHidden = scene == nil
            hint.text = scene == nil ? "  No Look Around there. Tap a nearby street  " : "  Tap the picture for full screen  "
        }
    }
}
