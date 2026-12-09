
import test from "node:test";
import assert from "node:assert/strict";

import {
assertFirestoreCompatible
} from "../utils/firestore-data-validator.js";


test("accepts Firestore-compatible primitive values", () => {
    assert.doesNotThrow(() => {
        assertFirestoreCompatible({
            string: "value",
            emptyString: "",
            boolean: true,
            falseBoolean: false,
            integer: 42,
            decimal: 12.5,
            zero: 0,
            negative: -10,
            nullValue: null
        });
    });
});


test("accepts nested arrays and plain objects", () => {
    assert.doesNotThrow(() => {
        assertFirestoreCompatible({
            product: {
                id: "product-001",
                attributes: [
                    {
                        name: "Colour",
                        value: "Black"
                    },
                    {
                        name: "Weight",
                        value: 2.5,
                        unit: "kg"
                    }
                ]
            }
        });
    });
});


test("accepts plain objects with a null prototype", () => {
    const value = Object.create(null);

    value.id = "product-001";
    value.title = "Example product";

    assert.doesNotThrow(() => {
        assertFirestoreCompatible(value);
    });
});


test("accepts repeated references that do not form cycles", () => {
    const shared = {
        id: "shared-001"
    };

    const value = {
        first: shared,
        second: shared
    };

    assert.doesNotThrow(() => {
        assertFirestoreCompatible(value);
    });
});


const invalidValues = [
    {
        name: "undefined",
        value: undefined,
        expectedMessage: /Undefined values/
    },
    {
        name: "NaN",
        value: NaN,
        expectedMessage: /finite/
    },
    {
        name: "positive Infinity",
        value: Infinity,
        expectedMessage: /finite/
    },
    {
        name: "negative Infinity",
        value: -Infinity,
        expectedMessage: /finite/
    },
    {
        name: "BigInt",
        value: 10n,
        expectedMessage: /BigInt/
    },
    {
        name: "function",
        value: () => {
        },
        expectedMessage: /Function/
    },
    {
        name: "symbol",
        value: Symbol("unsupported"),
        expectedMessage: /Symbol/
    },
    {
        name: "Date",
        value: new Date(),
        expectedMessage: /plain objects/
    },
    {
        name: "Map",
        value: new Map(),
        expectedMessage: /plain objects/
    },
    {
        name: "Set",
        value: new Set(),
        expectedMessage: /plain objects/
    },
    {
        name: "typed array",
        value: new Uint8Array([1, 2, 3]),
        expectedMessage: /plain objects/
    },
    {
        name: "custom class instance",
        value: new (class CustomValue {
            constructor() {
                this.value = "unsupported";
            }
        })(),
        expectedMessage: /plain objects/
    }
];


for (const invalid of invalidValues) {
    test(`rejects ${invalid.name}`, () => {
        assert.throws(
                () => assertFirestoreCompatible({
                value: invalid.value
            }),
                {
                    name: "TypeError",
                    message: invalid.expectedMessage
                }
        );
    });
}


test("rejects undefined values nested in objects", () => {
    assert.throws(
            () => assertFirestoreCompatible({
            product: {
                attributes: [
                    {
                        name: "Colour",
                        value: undefined
                    }
                ]
            }
        }),
            /product\.attributes\[0\]\.value/
            );
});


test("rejects undefined array elements", () => {
    assert.throws(
            () => assertFirestoreCompatible([
            "first",
            undefined,
            "third"
        ]),
            /Undefined values/
            );
});


test("rejects circular references", () => {
    const value = {
        id: "product-001"
    };

    value.self = value;

    assert.throws(
            () => assertFirestoreCompatible(value),
            /Circular references/
            );
});


test("rejects indirect circular references", () => {
    const first = {};
    const second = {};

    first.second = second;
    second.first = first;

    assert.throws(
            () => assertFirestoreCompatible(first),
            /Circular references/
            );
});


test("rejects sparse arrays", () => {
    const value = [];
    value.length = 2;
    value[1] = "second";

    assert.throws(
            () => assertFirestoreCompatible(value),
            /Sparse arrays/
            );
});


test("rejects symbol-keyed object properties", () => {
    const secret = Symbol("secret");

    const value = {
        id: "product-001"
    };

    value[secret] = "hidden";

    assert.throws(
            () => assertFirestoreCompatible(value),
            /Symbol-keyed object properties/
            );
});


test("rejects symbol-keyed array properties", () => {
    const secret = Symbol("secret");
    const value = ["first"];

    value[secret] = "hidden";

    assert.throws(
            () => assertFirestoreCompatible(value),
            /Symbol-keyed array properties/
            );
});


test("rejects non-enumerable object properties", () => {
    const value = {
        id: "product-001"
    };

    Object.defineProperty(value, "internal", {
        value: "hidden",
        enumerable: false
    });

    assert.throws(
            () => assertFirestoreCompatible(value),
            /enumerable data properties/
            );
});


test("rejects accessor properties without invoking getters", () => {
    let getterCalled = false;

    const value = {};

    Object.defineProperty(value, "computed", {
        enumerable: true,
        get() {
            getterCalled = true;
            return "computed";
        }
    });

    assert.throws(
            () => assertFirestoreCompatible(value),
            /enumerable data properties/
            );

    assert.equal(getterCalled, false);
});


test("rejects arrays with additional named properties", () => {
    const value = ["first"];
    value.description = "not an array element";

    assert.throws(
            () => assertFirestoreCompatible(value),
            /additional named properties/
            );
});


test("rejects arrays with custom prototypes", () => {
    const value = ["first"];

    Object.setPrototypeOf(value, {
        custom: true
    });

    assert.throws(
            () => assertFirestoreCompatible(value),
            {
                name: "TypeError",
                message: /standard arrays/
            }
    );
});


test("rejects array subclass instances", () => {
    class CustomArray extends Array {
    }

    const value = new CustomArray("first", "second");

    assert.throws(
            () => assertFirestoreCompatible(value),
            {
                name: "TypeError",
                message: /standard arrays/
            }
    );
});
