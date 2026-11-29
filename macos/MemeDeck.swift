import Cocoa

// The meme deck: sticker cards that slide in at the right edge of whichever screen your pointer is on,
// stack like a hand of cards (max 3), and fly away after a moment. Never takes focus or clicks.

private let CARD_LIFETIME = 2.8
private let MAX_CARDS = 3
private let STACK_STEP: CGFloat = 14        // older cards sit down/left by this much per depth
private let STACK_TILT: CGFloat = 3         // degrees per depth, alternating
private let PANEL_SIZE = NSSize(width: 380, height: 480)
private let SCREEN_MARGIN: CGFloat = 8
private let MAX_IMAGE = NSSize(width: 260, height: 200)
private let MAX_UPSCALE: CGFloat = 2
private let PAD: CGFloat = 14
private let SHADOW: CGFloat = 5
private let RADIUS: CGFloat = 18
private let BORDER: CGFloat = 2.5
private let IMAGE_CAPTION_SIZE: CGFloat = 20, STICKER_CAPTION_SIZE: CGFloat = 30
private let STICKER_WIDTH: CGFloat = 240, MIN_CARD_WIDTH: CGFloat = 200
private let SPRING = CAMediaTimingFunction(controlPoints: 0.3, 1.45, 0.5, 1)
private let INK = NSColor(srgbRed: 0x1e / 255, green: 0x1b / 255, blue: 0x18 / 255, alpha: 1)
private let CREAM = NSColor(srgbRed: 1, green: 0xfa / 255, blue: 0xf0 / 255, alpha: 1)
private let BUTTER = NSColor(srgbRed: 0xf8 / 255, green: 0xe0 / 255, blue: 0x8e / 255, alpha: 1)

/// Aspect-fit into the card's picture area (small memes may grow up to 2×). Pure, selftested.
func fittedImageSize(_ size: NSSize) -> NSSize {
    guard size.width > 0, size.height > 0 else { return .zero }
    let scale = min(MAX_IMAGE.width / size.width, MAX_IMAGE.height / size.height, MAX_UPSCALE)
    return NSSize(width: (size.width * scale).rounded(), height: (size.height * scale).rounded())
}

final class MemeDeck {
    private var panel: NSPanel?
    private var cards: [NSView] = [] // oldest first; newest is on top

    func show(caption: String, imageURL: URL?) {
        let panel = ensurePanel()
        if cards.isEmpty { moveToPointerScreen(panel) }
        let card = makeCard(caption: caption, image: imageURL.flatMap(NSImage.init(contentsOf:)))
        card.setFrameOrigin(NSPoint(x: PANEL_SIZE.width + 20, y: (PANEL_SIZE.height - card.frame.height) / 2))
        panel.contentView?.addSubview(card)
        cards.append(card)
        if cards.count > MAX_CARDS { dismiss(cards[0]) }
        restack()
        panel.orderFrontRegardless()
        DispatchQueue.main.asyncAfter(deadline: .now() + CARD_LIFETIME) { [weak self, weak card] in
            if let card { self?.dismiss(card) }
        }
    }

    // MARK: stack

    private func restack() {
        let live = cards.filter { $0.superview != nil }
        for (i, card) in live.enumerated() {
            let depth = CGFloat(live.count - 1 - i)
            let target = NSPoint(x: PANEL_SIZE.width - card.frame.width - SCREEN_MARGIN - STACK_STEP * depth,
                                 y: (PANEL_SIZE.height - card.frame.height) / 2 - STACK_STEP * depth)
            NSAnimationContext.runAnimationGroup { ctx in
                ctx.duration = 0.45
                ctx.timingFunction = SPRING
                ctx.allowsImplicitAnimation = true
                card.animator().setFrameOrigin(target)
                card.animator().frameCenterRotation = depth == 0 ? 0 : (Int(depth) % 2 == 1 ? STACK_TILT : -STACK_TILT) * depth
            }
        }
    }

    private func dismiss(_ card: NSView) {
        guard cards.contains(where: { $0 === card }) else { return }
        cards.removeAll { $0 === card }
        NSAnimationContext.runAnimationGroup({ ctx in
            ctx.duration = 0.35
            ctx.timingFunction = CAMediaTimingFunction(name: .easeIn)
            card.animator().setFrameOrigin(NSPoint(x: PANEL_SIZE.width + 40, y: card.frame.origin.y + 30))
            card.animator().alphaValue = 0
        }, completionHandler: { [weak self] in
            card.removeFromSuperview()
            guard let self else { return }
            if self.cards.isEmpty { self.panel?.orderOut(nil) } else { self.restack() }
        })
    }

    // MARK: window

    private func ensurePanel() -> NSPanel {
        if let panel { return panel }
        let p = NSPanel(contentRect: NSRect(origin: .zero, size: PANEL_SIZE), styleMask: [.borderless, .nonactivatingPanel],
                        backing: .buffered, defer: false)
        p.level = .statusBar
        p.isOpaque = false
        p.backgroundColor = .clear
        p.hasShadow = false
        p.ignoresMouseEvents = true
        p.hidesOnDeactivate = false
        p.isReleasedWhenClosed = false
        p.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .stationary, .ignoresCycle]
        p.contentView?.wantsLayer = true
        panel = p
        return p
    }

    private func moveToPointerScreen(_ panel: NSPanel) {
        let mouse = NSEvent.mouseLocation
        guard let screen = NSScreen.screens.first(where: { NSMouseInRect(mouse, $0.frame, false) }) ?? NSScreen.main else { return }
        let vf = screen.visibleFrame
        panel.setFrameOrigin(NSPoint(x: vf.maxX - PANEL_SIZE.width - SCREEN_MARGIN, y: vf.midY - PANEL_SIZE.height / 2))
    }

    // MARK: card

    private func makeCard(caption: String, image: NSImage?) -> NSView {
        let font = roundedFont(image == nil ? STICKER_CAPTION_SIZE : IMAGE_CAPTION_SIZE)
        let picture = image.map { fittedImageSize($0.size) } ?? .zero
        let width = image == nil ? STICKER_WIDTH : max(picture.width + PAD * 2, MIN_CARD_WIDTH)
        let textHeight = ceil((caption as NSString).boundingRect(with: NSSize(width: width - PAD * 2, height: 200),
                                                                 options: [.usesLineFragmentOrigin], attributes: [.font: font]).height)
        let height = PAD * 2 + textHeight + (image == nil ? 8 : picture.height + PAD)

        let container = NSView(frame: NSRect(x: 0, y: 0, width: width + SHADOW, height: height + SHADOW))
        container.wantsLayer = true
        let shadow = box(NSRect(x: SHADOW, y: 0, width: width, height: height), fill: INK, border: false)
        let body = box(NSRect(x: 0, y: SHADOW, width: width, height: height), fill: image == nil ? BUTTER : CREAM, border: true)
        container.addSubview(shadow)
        container.addSubview(body)

        let label = NSTextField(wrappingLabelWithString: caption)
        label.font = font
        label.textColor = INK
        label.alignment = .center
        label.maximumNumberOfLines = 3
        label.frame = NSRect(x: PAD, y: PAD + (image == nil ? 4 : 0), width: width - PAD * 2, height: textHeight)
        body.addSubview(label)

        if let image {
            let view = NSImageView(frame: NSRect(x: (width - picture.width) / 2, y: PAD * 2 + textHeight, width: picture.width, height: picture.height))
            view.image = image
            view.imageScaling = .scaleProportionallyUpOrDown
            view.animates = true // GIFs play
            view.wantsLayer = true
            view.layer?.cornerRadius = 10
            view.layer?.masksToBounds = true
            body.addSubview(view)
        }
        return container
    }

    private func box(_ frame: NSRect, fill: NSColor, border: Bool) -> NSView {
        let v = NSView(frame: frame)
        v.wantsLayer = true
        v.layer?.backgroundColor = fill.cgColor
        v.layer?.cornerRadius = RADIUS
        v.layer?.masksToBounds = true
        if border {
            v.layer?.borderWidth = BORDER
            v.layer?.borderColor = INK.cgColor
        }
        return v
    }

    private func roundedFont(_ size: CGFloat) -> NSFont {
        let base = NSFont.systemFont(ofSize: size, weight: .heavy)
        return base.fontDescriptor.withDesign(.rounded).flatMap { NSFont(descriptor: $0, size: size) } ?? base
    }
}

func runDeckSelfTest() {
    precondition(fittedImageSize(NSSize(width: 520, height: 200)) == NSSize(width: 260, height: 100), "wide image fits width")
    precondition(fittedImageSize(NSSize(width: 100, height: 400)) == NSSize(width: 50, height: 200), "tall image fits height")
    precondition(fittedImageSize(NSSize(width: 40, height: 30)) == NSSize(width: 80, height: 60), "tiny image grows at most 2×")
    precondition(fittedImageSize(.zero) == .zero, "broken image")
}
