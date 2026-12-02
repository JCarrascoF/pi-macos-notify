import AppKit
import Foundation

let env = ProcessInfo.processInfo.environment
let title = env["PI_DING_TITLE"] ?? "Pi"
let body = env["PI_DING_BODY"] ?? ""
let sound = env["PI_DING_SOUND"] ?? ""
let activateBundleId = env["PI_DING_ACTIVATE_BUNDLE_ID"] ?? ""

private func activateApp(bundleId: String) {
	guard !bundleId.isEmpty,
		let appUrl = NSWorkspace.shared.urlForApplication(withBundleIdentifier: bundleId)
	else { return }
	let config = NSWorkspace.OpenConfiguration()
	config.activates = true
	NSWorkspace.shared.openApplication(at: appUrl, configuration: config)
}

final class AppDelegate: NSObject, NSApplicationDelegate, NSUserNotificationCenterDelegate {
	func userNotificationCenter(
		_ center: NSUserNotificationCenter,
		shouldPresent notification: NSUserNotification
	) -> Bool {
		return true
	}

	func userNotificationCenter(
		_ center: NSUserNotificationCenter,
		didActivate notification: NSUserNotification
	) {
		if let bundleId = notification.userInfo?["bundleId"] as? String {
			activateApp(bundleId: bundleId)
		}
		NSApp.terminate(nil)
	}

	func applicationDidFinishLaunching(_ notification: Notification) {
		if let launchedNote = notification.userInfo?[NSApplication.launchUserNotificationUserInfoKey]
			as? NSUserNotification,
			let bundleId = launchedNote.userInfo?["bundleId"] as? String
		{
			activateApp(bundleId: bundleId)
			NSApp.terminate(nil)
			return
		}

		let center = NSUserNotificationCenter.default
		center.delegate = self

		let note = NSUserNotification()
		note.title = title
		note.informativeText = body
		if !sound.isEmpty && sound != "none" {
			note.soundName = sound
		}
		if !activateBundleId.isEmpty {
			note.userInfo = ["bundleId": activateBundleId]
		}
		center.deliver(note)

		DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) {
			NSApp.terminate(nil)
		}
	}
}

let app = NSApplication.shared
app.setActivationPolicy(.prohibited)
let delegate = AppDelegate()
app.delegate = delegate
app.run()
