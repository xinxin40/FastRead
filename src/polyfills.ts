// Map.prototype.getOrInsertComputed — available from Chrome 135 / V8 13.5
// Electron 40 ships Chrome 134, so we polyfill it here for pdfjs-dist v5.
if (!Map.prototype.getOrInsertComputed) {
  Map.prototype.getOrInsertComputed = function <K, V>(
    this: Map<K, V>,
    key: K,
    callbackFn: (key: K) => V,
  ): V {
    if (this.has(key)) {
      return this.get(key)!
    }
    const value = callbackFn(key)
    this.set(key, value)
    return value
  }
}
