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
    public let pluginMethods: [CAPPluginMethod] = [CAPPluginMethod(name: "open", returnType: CAPPluginReturnPromise)]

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
        DispatchQueue.main.async {
            let map = AppleMapViewController(pins: pins)
            map.modalPresentationStyle = .fullScreen
            self.bridge?.viewController?.present(map, animated: true)
            call.resolve()
        }
    }
}

final class AppleMapViewController: UIViewController, MKMapViewDelegate {
    private let map = MKMapView()
    private let pins: [MKPointAnnotation]
    private let location = CLLocationManager()

    init(pins: [MKPointAnnotation]) {
        self.pins = pins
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
        var row = [close, style]
        if #available(iOS 16.0, *) {
            row.append(button("Look Around", "binoculars.fill") { [weak self] in
                guard let self else { return }
                self.lookAround(at: self.map.centerCoordinate)
            })
        }
        let bar = UIStackView(arrangedSubviews: row)
        bar.spacing = 8
        bar.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(bar)
        NSLayoutConstraint.activate([
            bar.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            bar.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor, constant: 8),
        ])
    }

    private func button(_ title: String?, _ icon: String, _ action: @escaping () -> Void) -> UIButton {
        let b = UIButton(type: .system, primaryAction: UIAction { _ in action() })
        var c = UIButton.Configuration.filled()
        c.title = title
        c.image = UIImage(systemName: icon)
        c.imagePadding = 6
        c.preferredSymbolConfigurationForImage = UIImage.SymbolConfiguration(scale: .medium)
        c.cornerStyle = .capsule
        c.baseBackgroundColor = UIColor(white: 0.07, alpha: 0.92)
        c.baseForegroundColor = .white
        b.configuration = c
        return b
    }

    func mapView(_ mapView: MKMapView, viewFor annotation: MKAnnotation) -> MKAnnotationView? {
        guard annotation is MKPointAnnotation else { return nil }
        let view = MKMarkerAnnotationView(annotation: annotation, reuseIdentifier: nil)
        view.canShowCallout = true
        if #available(iOS 16.0, *) {
            let look = UIButton(type: .system)
            look.setImage(UIImage(systemName: "binoculars.fill"), for: .normal)
            look.frame = CGRect(x: 0, y: 0, width: 44, height: 44)
            look.accessibilityLabel = "Look Around"
            view.rightCalloutAccessoryView = look
        }
        return view
    }

    func mapView(_ mapView: MKMapView, annotationView view: MKAnnotationView, calloutAccessoryControlTapped control: UIControl) {
        if #available(iOS 16.0, *), let pin = view.annotation { lookAround(at: pin.coordinate) }
    }

    @available(iOS 16.0, *)
    private func lookAround(at coordinate: CLLocationCoordinate2D) {
        Task { @MainActor in
            if let scene = try? await MKLookAroundSceneRequest(coordinate: coordinate).scene {
                present(MKLookAroundViewController(scene: scene), animated: true)
            } else {
                let alert = UIAlertController(title: "No Look Around here",
                                              message: "Move the map to a nearby street and try again.",
                                              preferredStyle: .alert)
                alert.addAction(UIAlertAction(title: "OK", style: .default))
                present(alert, animated: true)
            }
        }
    }
}
