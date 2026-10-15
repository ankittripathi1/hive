#import <AppKit/AppKit.h>
#include <assert.h>

void hiveSetWindowMaterial(void *, int, int);

static void flush(void) {
    [[NSRunLoop mainRunLoop] runUntilDate:[NSDate dateWithTimeIntervalSinceNow:0.02]];
}

int main(void) {
    @autoreleasepool {
        [NSApplication sharedApplication];
        NSWindow *window = [[NSWindow alloc] initWithContentRect:NSMakeRect(0, 0, 300, 200)
            styleMask:NSWindowStyleMaskTitled backing:NSBackingStoreBuffered defer:NO];
        window.releasedWhenClosed = NO;
        void *pointer = (__bridge void *)window;
        hiveSetWindowMaterial(pointer, 1, 20);
        flush();
        assert(!window.opaque && window.backgroundColor.alphaComponent == 0.0);
        assert([window.appearance.name isEqualToString:NSAppearanceNameDarkAqua]);
        hiveSetWindowMaterial(pointer, 0, 0);
        flush();
        assert([window.appearance.name isEqualToString:NSAppearanceNameAqua]);
        hiveSetWindowMaterial(pointer, -1, -5);
        flush();
        assert(window.appearance == nil);
        [window close];
        hiveSetWindowMaterial(pointer, 1, 20);
        hiveSetWindowMaterial(NULL, 1, 20);
        flush();
        puts("Native material checks passed: dark, light, system, closed window.");
    }
}
