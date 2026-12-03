import AppKit
import Foundation

let env = ProcessInfo.processInfo.environment
let title = env["PI_MACOS_NOTIFY_TITLE"] ?? "Pi"
let body = env["PI_MACOS_NOTIFY_BODY"] ?? ""
let sound = env["PI_MACOS_NOTIFY_SOUND"] ?? ""
let activateBundleId = env["PI_MACOS_NOTIFY_ACTIVATE_BUNDLE_ID"] ?? ""

private func activateApp(bundleId: String) {
	guard !bundleId.isEmpty else { return }
	if let running = NSRunningApplication.runningApplications(withBundleIdentifier: bundleId).first {
		if #available(macOS 14.0, *) {
			NSApp.yieldActivation(to: running)
		}
		running.activate(options: .activateAllWindows)
	}

	let openTask = Process()
	openTask.executableURL = URL(fileURLWithPath: "/usr/bin/open")
	openTask.arguments = ["-b", bundleId]
	try? openTask.run()
	openTask.waitUntilExit()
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

		DispatchQueue.main.asyncAfter(deadline: .now() + 30.0) {
			NSApp.terminate(nil)
		}
	}
}

let app = NSApplication.shared
app.setActivationPolicy(.accessory)
let delegate = AppDelegate()
app.delegate = delegate
app.run()
