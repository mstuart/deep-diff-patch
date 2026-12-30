import test from "ava";
import { diff, patch } from "./index.js";

test("returns all operations for a large nested array", (t) => {
  const before = { items: [{ values: [] }] };
  const values = Array.from({ length: 600_000 }, (_, index) => index);
  const after = { items: [{ values }] };

  const operations = diff(before, after);

  t.is(operations.length, values.length);
  t.deepEqual(operations[0], {
    op: "add",
    path: "/items/0/values/0",
    value: 0,
  });
  t.deepEqual(operations.at(-1), {
    op: "add",
    path: `/items/0/values/${values.length - 1}`,
    value: values.length - 1,
  });
});

test("replace and remove require an existing own target", (t) => {
  for (const op of ["replace", "remove"]) {
    for (const path of ["/missing", "/toString"]) {
      t.throws(() => patch({}, [{ op, path, value: 1 }]), {
        instanceOf: TypeError,
      });
    }
  }
  t.deepEqual(
    patch({ value: 1 }, [{ op: "replace", path: "/value", value: 2 }]),
    { value: 2 }
  );
});

test("JSON pointers reject invalid tilde escapes", (t) => {
  for (const path of ["/bad~2key", "/trailing~", "/a~x/b"]) {
    t.throws(() => patch({}, [{ op: "add", path, value: 1 }]), {
      instanceOf: TypeError,
    });
  }
  t.deepEqual(patch({}, [{ op: "add", path: "/literal~02", value: 1 }]), {
    "literal~2": 1,
  });
});
