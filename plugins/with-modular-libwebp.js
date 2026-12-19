const { withPodfile } = require("expo/config-plugins");

const LINE = "pod 'libwebp', :modular_headers => true";

/**
 * sticker-kit is a Swift pod that does `import libwebp`. libwebp ships no module map, and CocoaPods
 * refuses to link a Swift pod against a dependency without one when building static libraries (the
 * Expo default). Asking for modular headers on libwebp alone fixes `pod install` without switching
 * the whole app to `use_frameworks!`.
 */
module.exports = function withModularLibwebp(config) {
  return withPodfile(config, (result) => {
    const podfile = result.modResults;
    if (podfile.contents.includes(LINE)) return result;
    const anchor = /^(\s*)use_expo_modules!.*$/m;
    if (!anchor.test(podfile.contents)) {
      throw new Error("with-modular-libwebp: could not find use_expo_modules! in the Podfile.");
    }
    podfile.contents = podfile.contents.replace(anchor, (line, indent) => `${line}\n${indent}${LINE}`);
    return result;
  });
};
