function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function escapeJsonPointer(segment) {
  return String(segment).replaceAll("~", "~0").replaceAll("/", "~1");
}

function canRecurse(oldValue, newValue) {
  return (
    (isObject(oldValue) && isObject(newValue)) ||
    (Array.isArray(oldValue) && Array.isArray(newValue))
  );
}

function diffArrays(oldArray, newArray, basePath, operations) {
  const sharedLength = Math.min(oldArray.length, newArray.length);

  // Compare the overlapping prefix and append any new trailing elements.
  for (let index = 0; index < newArray.length; index += 1) {
    const path = `${basePath}/${escapeJsonPointer(index)}`;
    const newValue = newArray[index];

    if (index >= oldArray.length) {
      operations.push({ op: "add", path, value: newValue });
      continue;
    }

    const oldValue = oldArray[index];
    if (canRecurse(oldValue, newValue)) {
      collectDiff(oldValue, newValue, path, operations);
    } else if (oldValue !== newValue) {
      operations.push({ op: "replace", path, value: newValue });
    }
  }

  // Remove trailing elements highest-index-first: each remove splices the
  // array, so ascending order would shift later indices and drop the wrong
  // elements. Descending order keeps every remaining index valid.
  for (let index = oldArray.length - 1; index >= sharedLength; index -= 1) {
    operations.push({
      op: "remove",
      path: `${basePath}/${escapeJsonPointer(index)}`,
    });
  }
}

function diffObjects(oldObject, newObject, basePath, operations) {
  const oldKeys = Object.keys(oldObject);
  const newKeys = Object.keys(newObject);

  for (const key of newKeys) {
    const path = `${basePath}/${escapeJsonPointer(key)}`;

    if (Object.prototype.propertyIsEnumerable.call(oldObject, key)) {
      const oldValue = oldObject[key];
      const newValue = newObject[key];
      if (canRecurse(oldValue, newValue)) {
        collectDiff(oldValue, newValue, path, operations);
      } else if (oldValue !== newValue) {
        operations.push({ op: "replace", path, value: newValue });
      }
    } else {
      operations.push({ op: "add", path, value: newObject[key] });
    }
  }

  for (const key of oldKeys) {
    if (Object.prototype.propertyIsEnumerable.call(newObject, key)) {
      continue;
    }

    const path = `${basePath}/${escapeJsonPointer(key)}`;
    operations.push({ op: "remove", path });
  }
}

function collectDiff(oldObject, newObject, basePath, operations) {
  if (Array.isArray(oldObject) && Array.isArray(newObject)) {
    diffArrays(oldObject, newObject, basePath, operations);
  } else {
    diffObjects(oldObject, newObject, basePath, operations);
  }
}

export function diff(oldObject, newObject, basePath = "") {
  const operations = [];
  collectDiff(oldObject, newObject, basePath, operations);
  return operations;
}

const arrayIndexPattern = /^(?:0|[1-9]\d*)$/u;
const invalidPointerEscapePattern = /~(?:[^01]|$)/u;

function arrayIndex(array, segment, allowAdd = false) {
  if (allowAdd && segment === "-") {
    return array.length;
  }
  const index = Number(segment);
  const maximum = allowAdd ? array.length : array.length - 1;
  if (
    !(arrayIndexPattern.test(segment) && Number.isSafeInteger(index)) ||
    index > maximum
  ) {
    throw new TypeError(`Invalid array index: ${segment}`);
  }
  return index;
}

function navigatePath(object, segments) {
  let current = object;
  for (const segment of segments) {
    const key = Array.isArray(current) ? arrayIndex(current, segment) : segment;
    if (!Object.hasOwn(current, key)) {
      throw new TypeError(
        `Cannot navigate through non-own property: ${segment}`
      );
    }

    current = current[key];
  }

  return current;
}

function parsePointer(path) {
  if (!path.startsWith("/")) {
    throw new TypeError("Expected a non-root JSON Pointer starting with '/'");
  }
  if (invalidPointerEscapePattern.test(path)) {
    throw new TypeError("Invalid JSON Pointer escape");
  }
  return path
    .slice(1)
    .split("/")
    .map((segment) => segment.replaceAll("~1", "/").replaceAll("~0", "~"));
}

function applyOperation(parent, key, operation) {
  switch (operation.op) {
    case "add":
    case "replace": {
      const value = structuredClone(operation.value);
      if (Array.isArray(parent) && operation.op === "add") {
        parent.splice(key, 0, value);
      } else if (key === "__proto__") {
        Object.defineProperty(parent, key, {
          configurable: true,
          enumerable: true,
          value,
          writable: true,
        });
      } else {
        parent[key] = value;
      }

      break;
    }

    case "remove": {
      if (Array.isArray(parent)) {
        parent.splice(key, 1);
      } else {
        delete parent[key];
      }

      break;
    }

    default: {
      throw new TypeError(`Unsupported patch operation: ${operation.op}`);
    }
  }
}

export function patch(object, operations) {
  const result = structuredClone(object);

  for (const operation of operations) {
    const segments = parsePointer(operation.path);
    const lastSegment = segments.pop();
    const parent =
      segments.length === 0 ? result : navigatePath(result, segments);
    const key = Array.isArray(parent)
      ? arrayIndex(parent, lastSegment, operation.op === "add")
      : lastSegment;

    if (
      (operation.op === "replace" || operation.op === "remove") &&
      !Object.hasOwn(parent, key)
    ) {
      throw new TypeError(`Patch target does not exist: ${operation.path}`);
    }
    applyOperation(parent, key, operation);
  }

  return result;
}

export { patch as applyPatch };
