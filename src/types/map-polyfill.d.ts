interface Map<K, V> {
  getOrInsertComputed(key: K, callbackFn: (key: K) => V): V
}
