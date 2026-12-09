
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


function formatPath(path) {
    return path || "(root)";
}


function reject(path, reason) {
    throw new TypeError(
            `Firestore data validation failed at ${formatPath(path)}: ${reason}`
            );
}


function validateArray(value, path, ancestors) {
    if (Object.getPrototypeOf(value) !== Array.prototype) {
        reject(
                path,
                "Only standard arrays are supported."
                );
    }

    if (ancestors.has(value)) {
        reject(path, "Circular references are not supported.");
    }

    ancestors.add(value);

    try {
        const keys = Reflect.ownKeys(value);

        for (const key of keys) {
            if (key === "length") {
                continue;
            }

            if (typeof key !== "string") {
                reject(path, "Symbol-keyed array properties are not supported.");
            }

            const index = Number(key);

            if (
                    !Number.isInteger(index) ||
                    index < 0 ||
                    index >= value.length ||
                    String(index) !== key
                    ) {
                reject(
                        path,
                        "Arrays cannot contain additional named properties."
                        );
            }

            const descriptor = Object.getOwnPropertyDescriptor(
                    value,
                    key
                    );

            if (
                    !descriptor ||
                    !descriptor.enumerable ||
                    !("value" in descriptor)
                    ) {
                reject(
                        `${path}[${key}]`,
                        "Array elements must be enumerable data properties."
                        );
            }
        }

        for (let index = 0; index < value.length; index++) {
            if (!Object.hasOwn(value, index)) {
                reject(
                        `${path}[${index}]`,
                        "Sparse arrays are not supported."
                        );
            }

            validateValue(
                    value[index],
                    `${path}[${index}]`,
                    ancestors
                    );
        }
    } finally {
        ancestors.delete(value);
    }
}


function validateObject(value, path, ancestors) {
    if (!isPlainObject(value)) {
        reject(
                path,
                "Only plain objects are supported."
                );
    }

    if (ancestors.has(value)) {
        reject(path, "Circular references are not supported.");
    }

    ancestors.add(value);

    try {
        for (const key of Reflect.ownKeys(value)) {
            if (typeof key !== "string") {
                reject(
                        path,
                        "Symbol-keyed object properties are not supported."
                        );
            }

            const propertyPath = path
                    ? `${path}.${key}`
                    : key;

            const descriptor = Object.getOwnPropertyDescriptor(
                    value,
                    key
                    );

            if (
                    !descriptor ||
                    !descriptor.enumerable ||
                    !("value" in descriptor)
                    ) {
                reject(
                        propertyPath,
                        "Object properties must be enumerable data properties."
                        );
            }

            validateValue(
                    descriptor.value,
                    propertyPath,
                    ancestors
                    );
        }
    } finally {
        ancestors.delete(value);
    }
}


function validateValue(value, path, ancestors) {
    if (value === null) {
        return;
    }

    switch (typeof value) {
        case "string":
        case "boolean":
            return;

        case "number":
            if (!Number.isFinite(value)) {
                reject(path, "Numbers must be finite.");
            }
            return;

        case "undefined":
            reject(path, "Undefined values are not supported.");
            return;

        case "bigint":
            reject(path, "BigInt values are not supported.");
            return;

        case "function":
            reject(path, "Function values are not supported.");
            return;

        case "symbol":
            reject(path, "Symbol values are not supported.");
            return;

        case "object":
            if (Array.isArray(value)) {
                validateArray(value, path, ancestors);
                return;
            }

            validateObject(value, path, ancestors);
            return;

        default:
            reject(path, "Unsupported value type.");
    }
}


/**
 * Validates that a value contains only Firestore-compatible
 * JavaScript data structures.
 *
 * This function does not modify or clone the supplied value.
 * It rejects unsupported values before persistence begins.
 *
 * Shared references are allowed. Circular references are not.
 *
 * @param {*} value
 * @returns {void}
 * @throws {TypeError}
 */
export function assertFirestoreCompatible(value) {
    validateValue(
            value,
            "",
            new WeakSet()
            );
}
