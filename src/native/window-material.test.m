#import <AppKit/AppKit.h>
#include <assert.h>

void hiveSetWindowMaterial(void *, bool, int, double);

static void flush(void) {
    [[NSRunLoop mainRunLoop] runUntilDate:[NSDate dateWithTimeIntervalSinceNow:0.02]];
}

static NSVisualEffectView *effect(NSWindow *window) {
    NSVisualEffectView *found = nil;
    for (NSView *view in window.contentView.subviews) {
        if ([view isKindOfClass:NSVisualEffectView.class]) {
            assert(found == nil); // Updates must reuse the existing material.
            found = (NSVisualEffectView *)view;
        }
    }
    return found;
}

int main(void) {
    @autoreleasepool {
        [NSApplication sharedApplication];
        NSWindow *window = [[NSWindow alloc] initWithContentRect:NSMakeRect(0, 0, 300, 200)
            styleMask:NSWindowStyleMaskTitled backing:NSBackingStoreBuffered defer:NO];
        window.releasedWhenClosed = NO;
        void *pointer = (__bridge void *)window;
        for (NSNumber *percent in @[@1, @35, @99]) {
            double amount = percent.doubleValue / 100.0;
            hiveSetWindowMaterial(pointer, true, 1, amount);
            flush();
            NSVisualEffectView *material = effect(window);
            assert(material && material.alphaValue == 1.0);
            assert(!window.opaque && window.backgroundColor.alphaComponent == 0.0);
            assert(material.blendingMode == NSVisualEffectBlendingModeBehindWindow);
            NSBitmapImageRep *mask = [NSBitmapImageRep imageRepWithData:material.maskImage.TIFFRepresentation];
            assert(mask && fabs([mask colorAtX:1 y:1].alphaComponent - amount) < 0.01);
        }
        hiveSetWindowMaterial(pointer, true, 0, 1.0);
        flush();
        assert(effect(window) && effect(window).maskImage == nil);
        assert([window.appearance.name isEqualToString:NSAppearanceNameAqua]);
        hiveSetWindowMaterial(pointer, true, -1, 0.0);
        flush();
        assert(effect(window) == nil && !window.opaque && window.appearance == nil);
        hiveSetWindowMaterial(pointer, true, 1, 0.01);
        flush();
        hiveSetWindowMaterial(pointer, false, 1, 0.01);
        flush();
        assert(effect(window) == nil);
        [window close];
        hiveSetWindowMaterial(pointer, true, 1, 0.01);
        hiveSetWindowMaterial(NULL, true, 1, 0.01);
        flush();
        puts("Native material checks passed: 1%, partial, full, off, and closed window.");
    }
}
