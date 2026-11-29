import Cocoa
import ServiceManagement

/// Start at Login via SMAppService (macOS 13+). The system's own Login Items list is the source of truth,
/// so the toggle can never disagree with System Settings.
extension AppDelegate {
    var isLaunchAtLoginOn: Bool { SMAppService.mainApp.status == .enabled }

    func setLaunchAtLogin(_ on: Bool) {
        let service = SMAppService.mainApp
        do {
            if on { try service.register() } else { try service.unregister() }
        } catch {
            NSLog("MechForAll: login item \(on ? "register" : "unregister") failed: \(error)")
            toast("error", on ? "macOS didn't let me start at login. Move MechForAll to Applications and try again."
                              : "Couldn't remove the login item. Turn it off in System Settings → Login Items.")
            return
        }
        if service.status == .requiresApproval {
            toast("ok", "Almost: allow MechForAll in System Settings → Login Items.")
            SMAppService.openSystemSettingsLoginItems()
        }
    }
}
