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
            let pin = SpotPin()
            pin.coordinate = CLLocationCoordinate2D(latitude: lat, longitude: lng)
            pin.view = SavedView(spot["look"])
            pin.title = spot["name"] as? String
            pin.subtitle = spot["category"] as? String
            return pin
        }
        // Optional: open zoomed on one place with its Look Around already showing.
        let focusInfo = call.getObject("focus")
        let focus = focusInfo.flatMap { f -> CLLocationCoordinate2D? in
            guard let lat = (f["lat"] as? NSNumber)?.doubleValue, let lng = (f["lng"] as? NSNumber)?.doubleValue else { return nil }
            return CLLocationCoordinate2D(latitude: lat, longitude: lng)
        }
        let focusName = focusInfo?["name"] as? String
        let focusView = SavedView(focusInfo?["look"])
        DispatchQueue.main.async {
            let map = AppleMapViewController(pins: pins, focus: focus, focusName: focusName, focusView: focusView)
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

/// The view picked ahead of time for a spot (src/lib/lookPoints.ts).
struct SavedView {
    /// Apple's Place ID. Asking for the place, not a coordinate, makes Apple
    /// aim the camera at its front door.
    let place: String?
    /// Neighbour the view belongs to, when it isn't the spot's own door.
    let near: String?
    /// Nearest street point with imagery, for spots Apple doesn't list and for
    /// phones older than iOS 18, which can't look a Place ID up.
    let point: CLLocationCoordinate2D?

    init?(_ value: Any?) {
        guard let v = value as? [String: Any] else { return nil }
        place = v["place"] as? String
        near = v["near"] as? String
        if let at = v["at"] as? [NSNumber], at.count == 2 {
            point = CLLocationCoordinate2D(latitude: at[0].doubleValue, longitude: at[1].doubleValue)
        } else {
            point = nil
        }
    }

    @available(iOS 16.0, *)
    @MainActor func scene() async -> (scene: MKLookAroundScene, point: CLLocationCoordinate2D?)? {
        if #available(iOS 18.0, *), let place = place, let id = MKMapItem.Identifier(rawValue: place),
           let item = try? await MKMapItemRequest(mapItemIdentifier: id).mapItem,
           let scene = try? await MKLookAroundSceneRequest(mapItem: item).scene {
            return (scene, nil)
        }
        if let point = point, let scene = try? await MKLookAroundSceneRequest(coordinate: point).scene {
            return (scene, point)
        }
        return nil
    }
}

final class SpotPin: MKPointAnnotation {
    var view: SavedView?
}

/// Small marker for the street point the Look Around camera is standing on.
final class LookAroundCameraPoint: NSObject, MKAnnotation {
    @objc dynamic var coordinate = CLLocationCoordinate2D()
    var title: String? = "Look Around camera"
}

final class AppleMapViewController: UIViewController, MKMapViewDelegate, UIGestureRecognizerDelegate {
    private let map = MKMapView()
    private let pins: [MKPointAnnotation]
    private let location = CLLocationManager()
    private let picked = MKPointAnnotation()
    private let camera = LookAroundCameraPoint()
    private let hint = UILabel()
    private var preview: UIViewController?
    private var spinner: UIActivityIndicatorView?
    private var appleMapsButton: UIButton?
    private var geocoder: CLGeocoder?
    /// The Look Around search engine (iOS 16+); kept untyped so this class can
    /// still compile for the iOS 15 deployment target.
    private var finder: AnyObject?
    /// The place being looked at: where the user tapped, or the venue pin.
    private var spot: (coordinate: CLLocationCoordinate2D, name: String?)?
    /// Bumped on every new search, so a slow answer for an old spot can never
    /// overwrite the preview for a newer one.
    private var search = 0
    private let focus: CLLocationCoordinate2D?
    private let focusName: String?
    private let focusView: SavedView?

    init(pins: [MKPointAnnotation], focus: CLLocationCoordinate2D? = nil, focusName: String? = nil, focusView: SavedView? = nil) {
        self.pins = pins
        self.focus = focus
        self.focusName = focusName
        self.focusView = focusView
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

            let spin = UIActivityIndicatorView(style: .medium)
            spin.color = .white
            spin.hidesWhenStopped = true
            spin.translatesAutoresizingMaskIntoConstraints = false
            view.addSubview(spin)
            spinner = spin

            // When Apple has no imagery anywhere near the venue, send people to
            // Apple Maps, which has its own nearest-street Look Around.
            let apple = button("Open in Apple Maps", "map") { [weak self] in self?.openInAppleMaps() }
            apple.isHidden = true
            apple.translatesAutoresizingMaskIntoConstraints = false
            view.addSubview(apple)
            appleMapsButton = apple

            let finder = LookAroundFinder()
            finder.onFinish = { [weak self] hit in self?.show(hit) }
            self.finder = finder

            NSLayoutConstraint.activate([
                look.view.topAnchor.constraint(equalTo: bar.bottomAnchor, constant: 10),
                look.view.leadingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.leadingAnchor, constant: 12),
                look.view.trailingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.trailingAnchor, constant: -12),
                look.view.heightAnchor.constraint(equalToConstant: 220),
                spin.centerXAnchor.constraint(equalTo: look.view.centerXAnchor),
                spin.centerYAnchor.constraint(equalTo: look.view.centerYAnchor),
                apple.centerXAnchor.constraint(equalTo: look.view.centerXAnchor),
                apple.centerYAnchor.constraint(equalTo: look.view.centerYAnchor),
                hint.centerXAnchor.constraint(equalTo: view.centerXAnchor),
                hint.widthAnchor.constraint(lessThanOrEqualTo: view.safeAreaLayoutGuide.widthAnchor, constant: -24),
                hint.bottomAnchor.constraint(equalTo: view.safeAreaLayoutGuide.bottomAnchor, constant: -32),
                hint.heightAnchor.constraint(equalToConstant: 28),
            ])
            if let focus = focus {
                map.region = MKCoordinateRegion(center: focus, latitudinalMeters: 350, longitudinalMeters: 350)
                picked.coordinate = focus
                picked.title = focusName ?? "Looking here"
                map.addAnnotation(picked)
                lookAround(at: focus, name: focusName, saved: focusView)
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
        if #available(iOS 16.0, *), let pin = view.annotation as? MKPointAnnotation, pin !== picked {
            // Bring the "looking here" pin to the venue so the map says what the
            // preview is for.
            picked.coordinate = pin.coordinate
            picked.title = pin.title ?? "Looking here"
            if !map.annotations.contains(where: { $0 === picked }) { map.addAnnotation(picked) }
            lookAround(at: pin.coordinate, name: pin.title, saved: (pin as? SpotPin)?.view)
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
        if annotation is LookAroundCameraPoint {
            let view = MKAnnotationView(annotation: annotation, reuseIdentifier: "camera")
            view.image = UIImage(systemName: "eye.circle.fill",
                                  withConfiguration: UIImage.SymbolConfiguration(pointSize: 20, weight: .semibold))
            view.tintColor = .white
            return view
        }
        guard annotation is MKPointAnnotation else { return nil }
        let view = MKMarkerAnnotationView(annotation: annotation, reuseIdentifier: nil)
        view.canShowCallout = true
        return view
    }

    // MARK: - Look Around (iOS 16+)

    @available(iOS 16.0, *)
    private var lookFinder: LookAroundFinder? { finder as? LookAroundFinder }

    /// Start a search for street-level imagery at `coordinate`. Any previous
    /// scene is cleared first: showing the last spot's street while the new
    /// search runs would be the one thing this screen must never do.
    @available(iOS 16.0, *)
    private func lookAround(at coordinate: CLLocationCoordinate2D, name: String? = nil, saved: SavedView? = nil) {
        search += 1
        spot = (coordinate, name)
        geocoder?.cancelGeocode()
        lookFinder?.cancel()
        (preview as? MKLookAroundViewController)?.scene = nil
        preview?.view.isHidden = false
        appleMapsButton?.isHidden = true
        spinner?.startAnimating()
        hint.text = name.map { "  Finding the street by \($0)…  " } ?? "  Looking around…  "
        map.removeAnnotation(camera)
        guard let saved = saved else { lookFinder?.start(spot: coordinate); return }
        let id = search
        Task { @MainActor [weak self] in
            let found = await saved.scene()
            guard let self = self, self.search == id else { return }
            guard let found = found else { self.lookFinder?.start(spot: coordinate); return }
            if let point = found.point {
                let meters = MKMapPoint(coordinate).distance(to: MKMapPoint(point))
                self.show(LookAroundFinder.Hit(scene: found.scene, coordinate: point, meters: meters))
            } else {
                self.spinner?.stopAnimating()
                (self.preview as? MKLookAroundViewController)?.scene = found.scene
                self.hint.text = "  \(saved.near.map { "View by \($0)" } ?? name ?? "Street view")  "
            }
        }
    }

    @available(iOS 16.0, *)
    private func show(_ hit: LookAroundFinder.Hit?) {
        let id = search
        spinner?.stopAnimating()
        guard let hit = hit, let look = preview as? MKLookAroundViewController else {
            preview?.view.isHidden = true
            appleMapsButton?.isHidden = false
            hint.text = "  No street-level imagery nearby  "
            return
        }
        look.scene = hit.scene
        preview?.view.isHidden = false
        camera.coordinate = hit.coordinate
        if !map.annotations.contains(where: { $0 === camera }) { map.addAnnotation(camera) }
        let meters = Int(hit.meters.rounded())
        hint.text = meters <= 5 ? "  Tap the picture for full screen  "
                                : "  \(meters) m from here · tap for full screen  "
        // Name the street the camera is on (Apple's geocoder, no key needed).
        let g = CLGeocoder()
        geocoder = g
        g.reverseGeocodeLocation(CLLocation(latitude: hit.coordinate.latitude, longitude: hit.coordinate.longitude)) { [weak self] placemarks, _ in
            guard let self = self, self.search == id,
                  let street = placemarks?.first?.thoroughfare else { return }
            self.hint.text = "  View from \(street) · \(meters) m  "
        }
    }

    @available(iOS 16.0, *)
    private func openInAppleMaps() {
        guard let spot = spot else { return }
        let item = MKMapItem(placemark: MKPlacemark(coordinate: spot.coordinate))
        item.name = spot.name ?? "Spot"
        _ = item.openInMaps(launchOptions: [
            MKLaunchOptionsMapSpanKey: NSValue(mkCoordinateSpan: MKCoordinateSpan(latitudeDelta: 0.0015, longitudeDelta: 0.0015)),
        ])
    }
}

/// Finds the nearest street with Apple Look Around imagery, nearest-first.
///
/// A venue pin usually sits inside a building, where Apple has no imagery. The
/// old search tried eight compass points at 40 m and then at 90 m and took the
/// first hit, so the street you got depended on which direction was probed
/// first, not on which street is actually closest.
///
/// This search asks three questions instead, and keeps the nearest answer:
///
/// 1. **The venue itself** — many spots front the street, so this is the exact
///    answer for free (one request).
/// 2. **The streets you can walk to** — Apple walking directions to four points
///    150 m away (N/E/S/W). The route lines start at the door and follow real
///    streets, so the points along them *are* the streets outside; they are
///    sampled every 12 m.
/// 3. **A fine ring** — 12 bearings at 35 m, 70 m and 105 m, for places Apple
///    can't route to (and to beat route points that happen to be farther).
///
/// Every probe is de-duplicated and tried nearest-first, six at a time. The
/// first hit within 40 m ends the search; otherwise the nearest hit wins. If
/// nothing hits, the caller gets `nil` and offers Apple Maps instead of a
/// misleading picture.
@available(iOS 16.0, *)
final class LookAroundFinder {
    struct Hit {
        let scene: MKLookAroundScene
        let coordinate: CLLocationCoordinate2D
        /// Distance from the venue to the probed street point, in metres.
        let meters: Double
    }

    /// Called on the main queue when the search ends. `nil` means no imagery.
    var onFinish: ((Hit?) -> Void)?

    private struct Candidate {
        let coordinate: CLLocationCoordinate2D
        let fromRoute: Bool
    }

    private let maxInFlight = 6
    private let goodEnough = 40.0   // metres; closer than this ends the search
    private let maxProbes = 64      // hard cap, so "no imagery" resolves in a few seconds
    private let deadline = 6.0      // seconds; stop starting new probes after this
    private let ringRadii = [35.0, 70.0, 105.0]
    private let routeMeters = 150.0
    private let routeStep = 12.0    // metres between route samples

    private var spot = CLLocationCoordinate2D()
    private var generation = 0
    private var candidates: [Candidate] = []
    private var next = 0
    private var probed = 0
    private var startedAt = Date()
    private var inFlight: [MKLookAroundSceneRequest] = []
    private var directions: [MKDirections] = []
    private var best: Hit?
    private var finished = true

    func start(spot: CLLocationCoordinate2D) {
        cancel()
        generation += 1
        let gen = generation
        finished = false
        best = nil
        next = 0
        probed = 0
        startedAt = Date()
        candidates = []
        self.spot = spot

        add(Candidate(coordinate: spot, fromRoute: false))
        for radius in ringRadii {
            for i in 0..<12 {
                add(Candidate(coordinate: pointAt(spot, meters: radius, bearing: Double(i) * 30), fromRoute: false))
            }
        }

        for bearing in stride(from: 0.0, to: 360.0, by: 90.0) {
            let destination = pointAt(spot, meters: routeMeters, bearing: bearing)
            let request = MKDirections.Request()
            request.source = MKMapItem(placemark: MKPlacemark(coordinate: spot))
            request.destination = MKMapItem(placemark: MKPlacemark(coordinate: destination))
            request.transportType = .walking
            let engine = MKDirections(request: request)
            directions.append(engine)
            engine.calculate { [weak self, weak engine] response, _ in
                DispatchQueue.main.async {
                    guard let self = self, self.generation == gen, !self.finished else { return }
                    if let engine = engine {
                        self.directions.removeAll { $0 === engine }
                    }
                    if let line = response?.routes.first?.polyline {
                        self.addRouteSamples(line)
                    }
                    self.pump()
                }
            }
        }
        pump()
    }

    /// Stops everything; a later `start` is the only thing that resumes.
    func cancel() {
        generation += 1
        finished = true
        directions.forEach { $0.cancel() }
        directions = []
        inFlight.forEach { $0.cancel() }
        inFlight = []
    }

    // MARK: candidates

    /// Insert into the not-yet-probed tail, keeping it sorted by distance from
    /// the venue. Near-duplicates (within 6 m) are dropped: Apple would return
    /// the same panorama anyway.
    private func add(_ candidate: Candidate) {
        if candidates.contains(where: { distanceBetween($0.coordinate, candidate.coordinate) < 6 }) { return }
        let d = distanceBetween(spot, candidate.coordinate)
        var i = next
        while i < candidates.count && distanceBetween(spot, candidates[i].coordinate) < d { i += 1 }
        candidates.insert(candidate, at: i)
    }

    /// Walking routes run along real streets, so points every `routeStep`
    /// metres along them are exactly the street points to probe. Samples are
    /// interpolated inside each polyline segment -- vertices alone would skip
    /// mid-block footage on long straight stretches (Two Urban Licks, in the
    /// 2026-12-29 audit).
    private func addRouteSamples(_ line: MKPolyline) {
        guard line.pointCount > 1 else { return }
        let points = line.points()
        var travelled = 0.0
        var nextSample = 8.0
        for i in 1..<line.pointCount {
            let a = points[i - 1]
            let b = points[i]
            let length = a.distance(to: b)
            guard length > 0 else { continue }
            while nextSample <= travelled + length && nextSample <= routeMeters {
                let t = (nextSample - travelled) / length
                let point = MKMapPoint(x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t)
                add(Candidate(coordinate: point.coordinate, fromRoute: true))
                nextSample += routeStep
            }
            travelled += length
            if travelled > routeMeters { break }
        }
    }

    // MARK: probing

    private func pump() {
        guard !finished else { return }
        while probed < maxProbes, Date().timeIntervalSince(startedAt) < deadline,
              inFlight.count < maxInFlight, next < candidates.count {
            let candidate = candidates[next]
            next += 1
            probed += 1
            let request = MKLookAroundSceneRequest(coordinate: candidate.coordinate)
            inFlight.append(request)
            request.getSceneWithCompletionHandler { [weak self, weak request] scene, _ in
                // The queue the handler runs on isn't documented; come back to main.
                DispatchQueue.main.async {
                    guard let self = self, let request = request else { return }
                    self.didProbe(request, candidate.coordinate, scene)
                }
            }
        }
        // Only conclude "nothing here" once every route has answered too.
        if !finished, inFlight.isEmpty, next >= candidates.count, directions.isEmpty {
            finish()
        }
    }

    private func didProbe(_ request: MKLookAroundSceneRequest, _ coordinate: CLLocationCoordinate2D, _ scene: MKLookAroundScene?) {
        guard !finished else { return }
        inFlight.removeAll { $0 === request }
        if let scene = scene {
            let d = distanceBetween(spot, coordinate)
            if best == nil || d < best!.meters {
                best = Hit(scene: scene, coordinate: coordinate, meters: d)
            }
            if d <= goodEnough { return finish() }
        }
        pump()
    }

    private func finish() {
        guard !finished else { return }
        finished = true
        directions.forEach { $0.cancel() }
        directions = []
        inFlight.forEach { $0.cancel() }
        inFlight = []
        let hit = best
        let gen = generation
        DispatchQueue.main.async { [weak self] in
            guard let self = self, self.generation == gen else { return }
            self.onFinish?(hit)
        }
    }
}

// MARK: - geometry

private let metersPerDegree = 111_320.0

/// Point `meters` away from `from` along a compass bearing (0 = north, clockwise).
private func pointAt(_ from: CLLocationCoordinate2D, meters: Double, bearing: Double) -> CLLocationCoordinate2D {
    let angle = bearing * .pi / 180
    let latitude = from.latitude + meters * cos(angle) / metersPerDegree
    let longitude = from.longitude + meters * sin(angle) / (metersPerDegree * cos(from.latitude * .pi / 180))
    return CLLocationCoordinate2D(latitude: latitude, longitude: longitude)
}

private func distanceBetween(_ a: CLLocationCoordinate2D, _ b: CLLocationCoordinate2D) -> Double {
    CLLocation(latitude: a.latitude, longitude: a.longitude)
        .distance(from: CLLocation(latitude: b.latitude, longitude: b.longitude))
}
