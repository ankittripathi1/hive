#import <AppKit/AppKit.h>

// Private CoreGraphics calls. The window server blurs what is behind the
// window by the given radius; 0 turns the blur off.
typedef int CGSConnectionID;
extern CGSConnectionID CGSMainConnectionID(void);
extern CGError CGSSetWindowBackgroundBlurRadius(CGSConnectionID connection, NSInteger windowNumber, int radius);

// Bun runs off the AppKit thread. Queue all window changes on the main thread;
// find the live window before using its pointer (it may have closed).
// mode: 1 dark, 0 light, anything else follows the system.
void hiveSetWindowMaterial(void *pointer, int mode, int radius) {
    dispatch_async(dispatch_get_main_queue(), ^{
        NSWindow *window = nil;
        for (NSWindow *candidate in NSApp.windows) {
            if ((__bridge void *)candidate == pointer) { window = candidate; break; }
        }
        if (!window) return;
        window.opaque = NO;
        window.backgroundColor = NSColor.clearColor;
        window.appearance = mode == 1 ? [NSAppearance appearanceNamed:NSAppearanceNameDarkAqua]
            : mode == 0 ? [NSAppearance appearanceNamed:NSAppearanceNameAqua] : nil;
        CGSSetWindowBackgroundBlurRadius(CGSMainConnectionID(), window.windowNumber, MAX(0, radius));
    });
}
