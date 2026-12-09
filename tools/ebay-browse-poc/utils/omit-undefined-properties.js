function isPlainObject(value) {
    if (
            value === null ||
            typeof value !== "object" ||
            Array.isArray(value)
            ) {
        return false;
    }

    const prototype = Object.getPrototypeOf(value);

    return (
            prototype === Object.prototype ||
            prototype === null
            );
}

/**
 * Recursively clones arrays and plain objects while omitting
 * object properties whose value is undefined.
 *
 * Undefined array elements are preserved for subsequent validation.
 * Circular references are preserved so that the Firestore validator
 * can identify and reject them.
 *
 * Unsupported object instances are preserved unchanged and must
 * be rejected by the Firestore compatibility validator.
 */
export function omitUndefinedProperties(value, seen = new WeakMap()) {
    if (
            value === null ||
            typeof value !== "object"
            ) {
        return value;
    }

    if (seen.has(value)) {
        return seen.get(value);
    }

    if (Array.isArray(value)) {
        const result = [];
        seen.set(value, result);

        for (const key of Reflect.ownKeys(value)) {
            if (key === "length") {
                continue;
            }

            const descriptor = Object.getOwnPropertyDescriptor(
                    value,
                    key
                    );

            if (!descriptor) {
                continue;
            }

            if ("value" in descriptor) {
                descriptor.value = omitUndefinedProperties(
                        descriptor.value,
                        seen
                        );
            }

            Object.defineProperty(result, key, descriptor);
        }

        return result;
    }

    if (!isPlainObject(value)) {
        return value;
    }

    const result = Object.create(
            Object.getPrototypeOf(value)
            );

    seen.set(value, result);

    for (const key of Reflect.ownKeys(value)) {
        const descriptor = Object.getOwnPropertyDescriptor(
                value,
                key
                );
        if (!descriptor) {
            continue;
        }

        if (
                "value" in descriptor &&
                descriptor.value === undefined &&
                typeof key === "string"
                ) {
            continue;
        }

        if ("value" in descriptor) {
            descriptor.value = omitUndefinedProperties(
                    descriptor.value,
                    seen
                    );
        }

        Object.defineProperty(result, key, descriptor);
    }

    return result;
}