import test from "ava";
import { applyPatch, diff, patch } from "./index.js";

test("a subtree diff uses the supplied JSON Pointer in the containing document", (t) => {
  const before = { "app/settings": { color: { contrast: "normal" } } };
  const operations = diff(
    before["app/settings"].color,
    { contrast: "high" },
    "/app~1settings/color"
  );

  t.deepEqual(operations, [
    {
      op: "replace",
      path: "/app~1settings/color/contrast",
      value: "high",
    },
  ]);
  t.deepEqual(patch(before, operations), {
    "app/settings": { color: { contrast: "high" } },
  });
});

test("patch values cannot mutate the input or the reusable patch", (t) => {
  for (const op of ["add", "replace"]) {
    const original = { nested: { value: 1 }, target: null };
    const operations = [
      { op, path: "/target", value: original.nested },
      { op: "replace", path: "/target/value", value: 2 },
    ];
    const result = patch(original, operations);
    t.is(result.target.value, 2);
    t.is(original.nested.value, 1);
    t.is(operations[0].value.value, 1);
    result.target.value = 3;
    t.is(operations[0].value.value, 1);
  }
});

test("inserting a shared value twice creates independent copies", (t) => {
  const value = { nested: 1 };
  const result = patch({}, [
    { op: "add", path: "/a", value },
    { op: "replace", path: "/a/nested", value: 2 },
    { op: "add", path: "/b", value },
  ]);
  t.deepEqual(result, { a: { nested: 2 }, b: { nested: 1 } });
  t.deepEqual(value, { nested: 1 });
});

test("round-trips empty object keys without changing neighboring fields", (t) => {
  const original = { "": { a: 1 }, a: 9 };
  const updated = { "": { a: 2 }, a: 9 };
  t.deepEqual(patch(original, diff(original, updated)), updated);
  t.deepEqual(patch({ "": 1 }, [{ op: "replace", path: "/", value: 2 }]), {
    "": 2,
  });
});

test("array add inserts at the requested index and supports append", (t) => {
  t.deepEqual(patch({ a: [1, 2] }, [{ op: "add", path: "/a/0", value: 0 }]), {
    a: [0, 1, 2],
  });
  t.deepEqual(patch([1], [{ op: "add", path: "/-", value: 2 }]), [1, 2]);
});

test("rejects invalid array indices instead of removing another element", (t) => {
  for (const segment of [
    "not-an-index",
    "-1",
    "01",
    "1.5",
    "1e0",
    "",
    "2",
    "-",
  ]) {
    const original = { a: [1, 2] };
    t.throws(() => patch(original, [{ op: "remove", path: `/a/${segment}` }]), {
      instanceOf: TypeError,
    });
    t.deepEqual(original, { a: [1, 2] });
  }
  t.throws(() => patch([1], [{ op: "add", path: "/2", value: 2 }]), {
    instanceOf: TypeError,
  });
  t.throws(
    () =>
      patch({ a: [{ x: 1 }] }, [{ op: "replace", path: "/a/00/x", value: 2 }]),
    { instanceOf: TypeError }
  );
});

test("distinguishes the empty-key pointer from unsupported root pointers", (t) => {
  t.throws(() => patch({}, [{ op: "add", path: "", value: 1 }]), {
    instanceOf: TypeError,
  });
  t.throws(() => patch({}, [{ op: "add", path: "a", value: 1 }]), {
    instanceOf: TypeError,
  });
});

// --- diff: additions ---

test("diff detects additions", (t) => {
  const result = diff({}, { a: 1 });
  t.deepEqual(result, [{ op: "add", path: "/a", value: 1 }]);
});

test("diff detects multiple additions", (t) => {
  const result = diff({}, { a: 1, b: 2 });
  t.is(result.length, 2);
  t.truthy(result.find((op) => op.path === "/a" && op.value === 1));
  t.truthy(result.find((op) => op.path === "/b" && op.value === 2));
});

// --- diff: removals ---

test("diff detects removals", (t) => {
  const result = diff({ a: 1 }, {});
  t.deepEqual(result, [{ op: "remove", path: "/a" }]);
});

test("diff detects multiple removals", (t) => {
  const result = diff({ a: 1, b: 2 }, {});
  t.is(result.length, 2);
  t.truthy(result.find((op) => op.path === "/a"));
  t.truthy(result.find((op) => op.path === "/b"));
});

// --- diff: replacements ---

test("diff detects replacements", (t) => {
  const result = diff({ a: 1 }, { a: 2 });
  t.deepEqual(result, [{ op: "replace", path: "/a", value: 2 }]);
});

test("diff detects type change as replacement", (t) => {
  const result = diff({ a: 1 }, { a: "one" });
  t.deepEqual(result, [{ op: "replace", path: "/a", value: "one" }]);
});

// --- diff: nested objects ---

test("diff handles nested objects", (t) => {
  const result = diff({ a: { b: 1 } }, { a: { b: 2 } });
  t.deepEqual(result, [{ op: "replace", path: "/a/b", value: 2 }]);
});

test("diff handles deeply nested additions", (t) => {
  const result = diff({ a: { b: {} } }, { a: { b: { c: 3 } } });
  t.deepEqual(result, [{ op: "add", path: "/a/b/c", value: 3 }]);
});

test("diff handles deeply nested removals", (t) => {
  const result = diff({ a: { b: { c: 3 } } }, { a: { b: {} } });
  t.deepEqual(result, [{ op: "remove", path: "/a/b/c" }]);
});

// --- diff: arrays ---

test("diff handles arrays by index", (t) => {
  const result = diff({ items: [1, 2, 3] }, { items: [1, 2, 4] });
  t.deepEqual(result, [{ op: "replace", path: "/items/2", value: 4 }]);
});

test("diff handles array additions", (t) => {
  const result = diff({ items: [1] }, { items: [1, 2] });
  t.deepEqual(result, [{ op: "add", path: "/items/1", value: 2 }]);
});

test("diff handles array removals", (t) => {
  const result = diff({ items: [1, 2] }, { items: [1] });
  t.deepEqual(result, [{ op: "remove", path: "/items/1" }]);
});

// --- diff: empty objects ---

test("diff with empty objects returns empty array", (t) => {
  t.deepEqual(diff({}, {}), []);
});

test("diff with identical objects returns empty array", (t) => {
  t.deepEqual(diff({ a: 1, b: "two" }, { a: 1, b: "two" }), []);
});

test("diff with identical nested objects returns empty array", (t) => {
  t.deepEqual(diff({ a: { b: { c: 1 } } }, { a: { b: { c: 1 } } }), []);
});

// --- patch: add ---

test("patch applies add operation", (t) => {
  const result = patch({}, [{ op: "add", path: "/a", value: 1 }]);
  t.deepEqual(result, { a: 1 });
});

test("patch applies nested add", (t) => {
  const result = patch({ a: {} }, [{ op: "add", path: "/a/b", value: 2 }]);
  t.deepEqual(result, { a: { b: 2 } });
});

// --- patch: remove ---

test("patch applies remove operation", (t) => {
  const result = patch({ a: 1, b: 2 }, [{ op: "remove", path: "/a" }]);
  t.deepEqual(result, { b: 2 });
});

test("patch applies nested remove", (t) => {
  const result = patch({ a: { b: 1, c: 2 } }, [{ op: "remove", path: "/a/b" }]);
  t.deepEqual(result, { a: { c: 2 } });
});

// --- patch: replace ---

test("patch applies replace operation", (t) => {
  const result = patch({ a: 1 }, [{ op: "replace", path: "/a", value: 2 }]);
  t.deepEqual(result, { a: 2 });
});

test("patch applies nested replace", (t) => {
  const result = patch({ a: { b: 1 } }, [
    { op: "replace", path: "/a/b", value: 99 },
  ]);
  t.deepEqual(result, { a: { b: 99 } });
});

// --- patch: multiple operations ---

test("patch applies multiple operations", (t) => {
  const result = patch({ a: 1, b: 2 }, [
    { op: "replace", path: "/a", value: 10 },
    { op: "add", path: "/c", value: 3 },
    { op: "remove", path: "/b" },
  ]);
  t.deepEqual(result, { a: 10, c: 3 });
});

// --- round-trip ---

test("diff then patch produces the new object", (t) => {
  const oldObject = { a: 1, b: { c: 2 }, d: [1, 2, 3] };
  const newObject = {
    a: 1,
    b: { c: 3 },
    d: [1, 2, 4],
    e: "new",
  };
  const operations = diff(oldObject, newObject);
  const result = patch(oldObject, operations);
  t.deepEqual(result, newObject);
});

test("round-trip with removals", (t) => {
  const oldObject = { a: 1, b: 2, c: 3 };
  const newObject = { a: 1 };
  const operations = diff(oldObject, newObject);
  const result = patch(oldObject, operations);
  t.deepEqual(result, newObject);
});

test("round-trip with nested changes", (t) => {
  const oldObject = { user: { age: 30, name: "Alice" } };
  const newObject = { user: { age: 30, email: "bob@test.com", name: "Bob" } };
  const operations = diff(oldObject, newObject);
  const result = patch(oldObject, operations);
  t.deepEqual(result, newObject);
});

// --- no mutation ---

test("patch does not mutate the input object", (t) => {
  const original = { a: 1, b: { c: 2 } };
  const originalCopy = structuredClone(original);
  patch(original, [{ op: "replace", path: "/a", value: 99 }]);
  t.deepEqual(original, originalCopy);
});

test("patch does not mutate nested objects", (t) => {
  const original = { a: { b: 1 } };
  const originalCopy = structuredClone(original);
  patch(original, [{ op: "replace", path: "/a/b", value: 99 }]);
  t.deepEqual(original, originalCopy);
});

// --- prototype pollution ---

test("patch rejects constructor/prototype pollution paths", (t) => {
  const property = "deepDiffPatchPolluted";
  t.teardown(() => {
    Reflect.deleteProperty(Object.prototype, property);
  });

  t.throws(
    () =>
      patch({}, [
        {
          op: "add",
          path: `/constructor/prototype/${property}`,
          value: "yes",
        },
      ]),
    { instanceOf: TypeError }
  );
  t.false(Object.hasOwn(Object.prototype, property));
});

test("patch rejects __proto__ pollution paths", (t) => {
  const property = "deepDiffPatchPolluted";
  t.teardown(() => {
    Reflect.deleteProperty(Object.prototype, property);
  });

  t.throws(
    () =>
      patch({}, [{ op: "add", path: `/__proto__/${property}`, value: "yes" }]),
    { instanceOf: TypeError }
  );
  t.false(Object.hasOwn(Object.prototype, property));
});

test("patch adds __proto__ as an own data property", (t) => {
  const value = { safe: true };
  const result = patch({}, [{ op: "add", path: "/__proto__", value }]);

  t.is(Object.getPrototypeOf(result), Object.prototype);
  t.true(Object.hasOwn(result, "__proto__"));
  t.deepEqual(
    Object.getOwnPropertyDescriptor(result, "__proto__")?.value,
    value
  );
});

// --- applyPatch alias ---

test("applyPatch is an alias for patch", (t) => {
  t.is(applyPatch, patch);
});

test("applyPatch works the same as patch", (t) => {
  const result = applyPatch({ a: 1 }, [
    { op: "replace", path: "/a", value: 2 },
  ]);
  t.deepEqual(result, { a: 2 });
});

// --- edge cases ---

test("diff with boolean values", (t) => {
  const result = diff({ flag: true }, { flag: false });
  t.deepEqual(result, [{ op: "replace", path: "/flag", value: false }]);
});

test("diff with null values", (t) => {
  const result = diff({ a: null }, { a: 1 });
  t.deepEqual(result, [{ op: "replace", path: "/a", value: 1 }]);
});

test("patch with empty operations", (t) => {
  const result = patch({ a: 1 }, []);
  t.deepEqual(result, { a: 1 });
});

test("patch rejects unsupported operations instead of silently ignoring them", (t) => {
  t.throws(() => patch({ a: 1 }, [{ op: "move", path: "/a" }]), {
    instanceOf: TypeError,
    message: "Unsupported patch operation: move",
  });
});

test("diff handles mixed additions, removals, and replacements", (t) => {
  const oldObject = { a: 1, b: 2, c: 3 };
  const newObject = { a: 10, c: 3, d: 4 };
  const operations = diff(oldObject, newObject);
  const result = patch(oldObject, operations);
  t.deepEqual(result, newObject);
});

test("diff handles arrays with objects", (t) => {
  const oldObject = { items: [{ id: 1, name: "a" }] };
  const newObject = { items: [{ id: 1, name: "b" }] };
  const operations = diff(oldObject, newObject);
  t.deepEqual(operations, [
    { op: "replace", path: "/items/0/name", value: "b" },
  ]);
});

test("diff/patch round-trips arrays that shrink by more than one element", (t) => {
  const oldObject = { items: [1, 2, 3, 4, 5] };
  const newObject = { items: [1, 2] };
  const operations = diff(oldObject, newObject);
  t.deepEqual(patch(oldObject, operations), newObject);
});

test("diff/patch round-trips a top-level array losing several trailing items", (t) => {
  const oldArray = ["a", "b", "c", "d"];
  const newArray = ["a"];
  t.deepEqual(patch(oldArray, diff(oldArray, newArray)), newArray);
});

test("array diffs compare positions when an element is prepended", (t) => {
  const original = ["b", "c"];
  const updated = ["a", "b", "c"];
  const operations = diff(original, updated);
  t.deepEqual(operations, [
    { op: "replace", path: "/0", value: "a" },
    { op: "replace", path: "/1", value: "b" },
    { op: "add", path: "/2", value: "c" },
  ]);
  t.deepEqual(patch(original, operations), updated);
  t.deepEqual(original, ["b", "c"]);
});

test("diff tracks nested properties becoming enumerable or hidden", (t) => {
  const oldObject = {
    nested: Object.defineProperty({ removed: 2 }, "added", { value: 1 }),
  };
  const newObject = {
    nested: Object.defineProperty({ added: 1 }, "removed", { value: 2 }),
  };

  const operations = diff(oldObject, newObject);
  t.deepEqual(operations, [
    { op: "add", path: "/nested/added", value: 1 },
    { op: "remove", path: "/nested/removed" },
  ]);
  t.deepEqual(patch(oldObject, operations), { nested: { added: 1 } });
});
