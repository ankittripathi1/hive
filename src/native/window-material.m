#import <AppKit/AppKit.h>
#import <objc/runtime.h>

static char materialKey;

// Bun runs off the AppKit thread. Queue all view mutations on the main thread;
// find the live window before dereferencing its pointer (it may have closed).
void hiveSetWindowMaterial(void *pointer, bool enabled, int mode, double amount) {
    dispatch_async(dispatch_get_main_queue(), ^{
        NSWindow *window = nil;
        for (NSWindow *candidate in NSApp.windows) {
            if ((__bridge void *)candidate == pointer) { window = candidate; break; }
        }
        if (!window || !window.contentView) return;
        window.opaque = NO;
        window.backgroundColor = NSColor.clearColor;
        window.appearance = mode == 1 ? [NSAppearance appearanceNamed:NSAppearanceNameDarkAqua]
            : mode == 0 ? [NSAppearance appearanceNamed:NSAppearanceNameAqua] : nil;
        NSVisualEffectView *material = objc_getAssociatedObject(window, &materialKey);
        double blend = fmin(1.0, fmax(0.0, amount));
        if (!enabled || blend == 0.0) {
            [material removeFromSuperview];
            objc_setAssociatedObject(window, &materialKey, nil, OBJC_ASSOCIATION_RETAIN_NONATOMIC);
            return;
        }
        if (!material) {
            material = [[NSVisualEffectView alloc] initWithFrame:window.contentView.bounds];
            material.autoresizingMask = NSViewWidthSizable | NSViewHeightSizable;
            material.material = NSVisualEffectMaterialUnderWindowBackground;
            material.blendingMode = NSVisualEffectBlendingModeBehindWindow;
            material.state = NSVisualEffectStateFollowsWindowActiveState;
            [window.contentView addSubview:material positioned:NSWindowBelow relativeTo:nil];
            objc_setAssociatedObject(window, &materialKey, material, OBJC_ASSOCIATION_RETAIN_NONATOMIC);
        }
        // Behind-window materials are composited by the window server. Fading
        // the NSView does not reliably fade that backdrop; mask the material.
        material.alphaValue = 1.0;
        if (blend == 1.0) {
            material.maskImage = nil;
        } else {
            NSImage *mask = [NSImage imageWithSize:NSMakeSize(3, 3) flipped:NO drawingHandler:^BOOL(NSRect rect) {
                [[NSColor colorWithWhite:1.0 alpha:blend] setFill];
                NSRectFill(rect);
                return YES;
            }];
            mask.capInsets = NSEdgeInsetsMake(1, 1, 1, 1);
            mask.resizingMode = NSImageResizingModeStretch;
            material.maskImage = mask;
        }
    });
}
