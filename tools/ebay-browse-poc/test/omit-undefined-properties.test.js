
import test from "node:test";
import assert from "node:assert/strict";

import {
omitUndefinedProperties
        } from "../utils/omit-undefined-properties.js";


test("recursively omits undefined object properties", () => {
    const input = {
        id: "product-001",
        optional: undefined,
        category: {
            id: "electronics",
            parentId: undefined
        },
        attributes: [
            {
                name: "Colour",
                value: "Black",
                unit: undefined
            }
        ]
    };

    const result = omitUndefinedProperties(input);

    assert.deepEqual(result, {
        id: "product-001",
        category: {
            id: "electronics"
        },
        attributes: [
            {
                name: "Colour",
                value: "Black"
            }
        ]
    });
});


test("preserves null values", () => {
    const input = {
        subtitle: null,
        description: null,
        category: {
            parentId: null
        }
    };

    const result = omitUndefinedProperties(input);

    assert.deepEqual(result, input);
    assert.equal(result.subtitle, null);
    assert.equal(result.category.parentId, null);
});


test("creates independent copies of nested arrays and plain objects", () => {
    const input = {
        category: {
            id: "electronics"
        },
        attributes: [
            {
                name: "Colour",
                value: "Black"
            }
        ]
    };

    const result = omitUndefinedProperties(input);

    assert.notStrictEqual(result, input);
    assert.notStrictEqual(result.category, input.category);
    assert.notStrictEqual(result.attributes, input.attributes);
    assert.notStrictEqual(
            result.attributes[0],
            input.attributes[0]
            );

    result.category.id = "modified";
    result.attributes[0].value = "White";

    assert.equal(input.category.id, "electronics");
    assert.equal(input.attributes[0].value, "Black");
});


test("preserves undefined array elements for subsequent validation", () => {
    const input = {
        values: [
            "first",
            undefined,
            "third"
        ]
    };

    const result = omitUndefinedProperties(input);

    assert.equal(result.values.length, 3);
    assert.equal(result.values[1], undefined);
    assert.equal(1 in result.values, true);
});


test("preserves circular references for subsequent validation", () => {
    const input = {
        id: "product-001"
    };

    input.self = input;

    const result = omitUndefinedProperties(input);

    assert.notStrictEqual(result, input);
    assert.strictEqual(result.self, result);
});


test("preserves symbol-keyed properties for subsequent validation", () => {
    const secret = Symbol("secret");

    const input = {
        id: "product-001"
    };

    input[secret] = "hidden";

    const result = omitUndefinedProperties(input);

    assert.equal(result[secret], "hidden");
    assert.deepEqual(
            Object.getOwnPropertySymbols(result),
            [secret]
            );
});


test("preserves non-enumerable properties for subsequent validation", () => {
    const input = {
        id: "product-001"
    };

    Object.defineProperty(input, "internal", {
        value: "hidden",
        enumerable: false,
        writable: true,
        configurable: true
    });

    const result = omitUndefinedProperties(input);

    const descriptor = Object.getOwnPropertyDescriptor(
            result,
            "internal"
            );

    assert.equal(descriptor.value, "hidden");
    assert.equal(descriptor.enumerable, false);
});


test("preserves accessor properties without invoking them", () => {
    let getterCalled = false;

    const input = {};

    Object.defineProperty(input, "computed", {
        enumerable: true,
        configurable: true,
        get() {
            getterCalled = true;
            return "computed value";
        }
    });

    const result = omitUndefinedProperties(input);

    assert.equal(getterCalled, false);

    const descriptor = Object.getOwnPropertyDescriptor(
            result,
            "computed"
            );

    assert.equal(typeof descriptor.get, "function");
    assert.equal(getterCalled, false);
});
