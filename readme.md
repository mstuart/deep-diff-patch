<div align="center">
  <img
    src="docs/assets/logo.svg"
    alt="deep-diff-patch — Compute a minimal JSON-serializable diff between objects and apply it as a patch"
    width="720"
  >
</div>

<p align="center">
  <strong
    >Compute a minimal JSON-serializable diff between objects and apply it as a
    patch</strong
  >
</p>

<p align="center">
  <a
    href="https://github.com/mstuart/deep-diff-patch/actions/workflows/main.yml"
    ><img
      src="https://github.com/mstuart/deep-diff-patch/actions/workflows/main.yml/badge.svg"
      alt="CI"
    ></a
  >
  <a href="LICENSE"
    ><img
      src="https://img.shields.io/badge/license-MIT-blue.svg"
      alt="License: MIT"
    ></a
  >
  <a href="https://www.npmjs.com/package/deep-diff-patch"
    ><img
      src="https://img.shields.io/npm/v/deep-diff-patch?label=npm"
      alt="npm"
    ></a
  >
  <a href="https://deepwiki.com/mstuart/deep-diff-patch"
    ><img src="https://deepwiki.com/badge.svg" alt="Ask DeepWiki"></a
  >
  <a href="https://socket.dev/npm/package/deep-diff-patch"
    ><img
      src="https://socket.dev/api/badge/npm/package/deep-diff-patch"
      alt="Socket"
    ></a
  >
  <img
    src="https://img.shields.io/badge/node-%E2%89%A520-339933.svg"
    alt="Node 20+"
  >
</p>

---

## Install

```sh
npm install deep-diff-patch
```

## Usage

```js
import { diff, patch } from "deep-diff-patch";

const oldObject = { name: "Alice", age: 30, city: "NYC" };
const newObject = { name: "Alice", age: 31, email: "alice@test.com" };

const operations = diff(oldObject, newObject);
//=> [
//   {op: 'replace', path: '/age', value: 31},
//   {op: 'add', path: '/email', value: 'alice@test.com'},
//   {op: 'remove', path: '/city'}
// ]

const result = patch(oldObject, operations);
//=> {name: 'Alice', age: 31, email: 'alice@test.com'}
```

## API

### diff(oldObject, newObject, basePath?)

Returns an array of operations describing the changes from `oldObject` to `newObject`.

Each operation has the shape `{op, path, value?}` where:

- `op` is `'add'`, `'remove'`, or `'replace'`
- `path` uses JSON Pointer format ([RFC 6901](https://tools.ietf.org/html/rfc6901)): `/key/nested/0`
- `value` is present for `add` and `replace` operations

Recursively compares nested objects and arrays by index. Array diffs are positional, not a shortest edit script: prepending an element can produce replacements for the existing indices followed by an addition, rather than a single insertion. Applying the resulting operations still reconstructs the updated array.

Use `basePath` to diff a subtree and apply the operations to its containing
document. Pass a JSON Pointer with each segment already escaped, for example
`/settings/theme`. The default empty pointer makes operations relative to
the supplied values.

```js
const before = { settings: { theme: { contrast: "normal" } } };
const operations = diff(
  before.settings.theme,
  { contrast: "high" },
  "/settings/theme"
);
patch(before, operations);
//=> {settings: {theme: {contrast: 'high'}}}
```

### patch(object, operations)

Applies an array of operations to a deep clone of `object` and returns the new object. The input is never mutated.

Object keys may be empty strings: `/` identifies an empty key, and `//a` identifies `a` inside that key. Root operations with the empty pointer are not supported.

An array `add` inserts at the specified index; `/-` appends. Array indices must be canonical non-negative integers within the operation's bounds. Invalid indices throw instead of changing another element. Both `diff` and `patch` support top-level arrays, including their TypeScript declarations.

### applyPatch(object, operations)

Alias for `patch`.

## Related

- [error-serialize](https://github.com/mstuart/error-serialize) - Serialize/deserialize errors to plain objects

## License

MIT
