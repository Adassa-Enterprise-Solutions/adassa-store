
import test from "node:test";
import assert from "node:assert/strict";

import { createOffer } from "../models/offer.js";

import {
validateOffer,
        assertOffer
} from "../schemas/offer-schema.js";

const validOffer = createOffer({
    id: "dpb-farm:swordtail:direct",
    productId: "dpb-farm:swordtail",
    provider: "dpb-farm",
    offerType: "direct",
    price: {
        amount: "500.00",
        currency: "JMD"
    },
    availability: {
        status: "in_stock",
        quantity: 24
    },
    purchaseUrl: "https://example.com/pay/swordtail"
});

test("accepts a valid direct fish-farm offer", () => {
    assert.deepEqual(validateOffer(validOffer), []);
    assert.equal(assertOffer(validOffer), validOffer);
});


test("accepts a valid canonical seller", () => {
    const offer = {
        ...validOffer,
        seller: {
            id: "example-seller",
            name: "Example Seller",
            location: "San Jose, CA, US"
        }
    };

    assert.deepEqual(validateOffer(offer), []);
});

test("accepts nullable canonical seller fields", () => {
    const offer = {
        ...validOffer,
        seller: {
            id: "example-seller",
            name: null,
            location: null
        }
    };

    assert.deepEqual(validateOffer(offer), []);
});

test("accepts a null seller", () => {
    const offer = {
        ...validOffer,
        seller: null
    };

    assert.deepEqual(validateOffer(offer), []);
});

test("rejects missing canonical seller fields", () => {
    for (const field of ["id", "name", "location"]) {
        const seller = {
            id: "example-seller",
            name: "Example Seller",
            location: "San Jose, CA, US"
        };
        delete seller[field];

        const offer = {
            ...validOffer,
            seller
        };

        assert.ok(
                validateOffer(offer).some(error =>
            error.includes(`Offer seller ${field}`)
        ),
                `Expected missing seller ${field} to be rejected`
                );
    }
});

test("rejects invalid canonical seller field values", () => {
    for (const field of ["id", "name", "location"]) {
        for (const value of ["", 123, false, {}]) {
            const offer = {
                ...validOffer,
                seller: {
                    id: "example-seller",
                    name: "Example Seller",
                    location: "San Jose, CA, US",
                    [field]: value
                }
            };
            assert.ok(
                    validateOffer(offer).some(error =>
                error.includes(`Offer seller ${field}`)
            ),
                    `Expected invalid seller ${field} value to be rejected`
                    );
        }
    }
});

test("accepts an affiliate offer without a known price", () => {
    const offer = createOffer({
        id: "amazon:book-001",
        productId: "amazon:book-product-001",
        provider: "amazon",
        offerType: "affiliate",
        externalProductId: "B012345678",
        purchaseUrl: "https://example.com/affiliate"
    });

    assert.deepEqual(validateOffer(offer), []);
});

test("rejects a missing product ID", () => {
    const offer = {
        ...validOffer,
        productId: null
    };

    assert.ok(
            validateOffer(offer).includes(
            "Offer product ID is required."
            )
            );
});

test("rejects an invalid offer type", () => {
    const offer = {
        ...validOffer,
        offerType: "reseller"
    };

    assert.ok(
            validateOffer(offer).includes(
            "Offer type is invalid."
            )
            );
});

test("rejects an invalid price", () => {
    const offer = {
        ...validOffer,
        price: {
            amount: "invalid",
            currency: "JMD"
        }
    };

    assert.ok(
            validateOffer(offer).includes(
            "Offer price has an invalid structure."
            )
            );
});

test("rejects a negative stock quantity", () => {
    const offer = {
        ...validOffer,
        availability: {
            status: "in_stock",
            quantity: -1
        }
    };

    assert.ok(
            validateOffer(offer).includes(
            "Offer quantity must be a non-negative integer or null."
            )
            );
});

test("rejects an invalid availability status", () => {
    const offer = {
        ...validOffer,
        availability: {
            status: "available",
            quantity: 24
        }
    };

    assert.ok(
            validateOffer(offer).includes(
            "Offer availability status is invalid."
            )
            );
});

test("assertOffer rejects invalid offers", () => {
    const offer = {
        ...validOffer,
        id: null
    };

    assert.throws(
            () => assertOffer(offer),
            /Invalid offer/
            );
});

test("accepts valid positive decimal prices", () => {
    for (const amount of ["25", "25.99", "0.0001"]) {
        const offer = {
            ...validOffer,
            price: {
                amount,
                currency: "JMD"
            }
        };
        assert.deepEqual(validateOffer(offer), []);
    }
});

test("rejects zero prices", () => {
    for (const amount of ["0", "0.00"]) {
        const offer = {
            ...validOffer,
            price: {
                amount,
                currency: "JMD"
            }
        };
        assert.ok(
                validateOffer(offer).includes(
                "Offer price has an invalid structure."
                )
                );
    }
});

test("rejects invalid decimal price formats", () => {
    for (const amount of ["-5.00", "01.50", "12.12345", "12."]) {
        const offer = {
            ...validOffer,
            price: {
                amount,
                currency: "JMD"
            }
        };
        assert.ok(
                validateOffer(offer).includes(
                "Offer price has an invalid structure."
                )
                );
    }
});

test("rejects numeric price amounts", () => {
    const offer = {
        ...validOffer,
        price: {
            amount: 500,
            currency: "JMD"
        }
    };

    assert.ok(
            validateOffer(offer).includes(
            "Offer price has an invalid structure."
            )
            );
});

test("accepts valid ISO currency codes", () => {
    for (const currency of ["JMD", "USD", "EUR"]) {
        const offer = {
            ...validOffer,
            price: {
                amount: "100.00",
                currency
            }
        };
        assert.deepEqual(validateOffer(offer), []);
    }
});

test("rejects unsupported currency codes", () => {
    const offer = {
        ...validOffer,
        price: {
            amount: "100.00",
            currency: "XYZ"
        }
    };

    assert.ok(
            validateOffer(offer).includes(
            "Offer price has an invalid structure."
            )
            );
});

test("accepts a null purchase URL", () => {
    const offer = {
        ...validOffer,
        purchaseUrl: null
    };

    assert.deepEqual(validateOffer(offer), []);
});

test("accepts valid HTTP and HTTPS purchase URLs", () => {
    for (const purchaseUrl of [
        "http://example.com/product",
        "https://example.com/product"
    ]) {
        const offer = {
            ...validOffer,
            purchaseUrl
        };
        assert.deepEqual(validateOffer(offer), []);
    }
});

test("rejects a relative purchase URL", () => {
    const offer = {
        ...validOffer,
        purchaseUrl: "/products/swordtail"
    };

    assert.ok(
            validateOffer(offer).includes(
            "Offer purchase URL must be a valid HTTP or HTTPS URL or null."
            )
            );
});

test("rejects a non-HTTP purchase URL", () => {
    const offer = {
        ...validOffer,
        purchaseUrl: "javascript:alert(1)"
    };

    assert.ok(
            validateOffer(offer).includes(
            "Offer purchase URL must be a valid HTTP or HTTPS URL or null."
            )
            );
});

test("rejects an empty purchase URL", () => {
    const offer = {
        ...validOffer,
        purchaseUrl: ""
    };

    assert.ok(
            validateOffer(offer).includes(
            "Offer purchase URL must be a valid HTTP or HTTPS URL or null."
            )
            );
});

test("accepts a null offer condition", () => {
    const offer = {
        ...validOffer,
        condition: null
    };

    assert.deepEqual(validateOffer(offer), []);
});

test("accepts a non-empty offer condition", () => {
    const offer = {
        ...validOffer,
        condition: "New"
    };

    assert.deepEqual(validateOffer(offer), []);
});

test("rejects an empty offer condition", () => {
    const offer = {
        ...validOffer,
        condition: ""
    };

    assert.ok(
            validateOffer(offer).includes(
            "Offer condition must be a non-empty string or null."
            )
            );
});

test("accepts valid shipping information", () => {
    const offer = {
        ...validOffer,
        shipping: [
            {
                cost: {
                    amount: "12.50",
                    currency: "USD"
                },
                service: "Standard Shipping",
                estimatedDeliveryStart: "2026-12-10T00:00:00Z",
                estimatedDeliveryEnd: "2026-12-15T00:00:00Z"
            }
        ]
    };

    assert.deepEqual(validateOffer(offer), []);
});

test("accepts nullable shipping fields", () => {
    const offer = {
        ...validOffer,
        shipping: [
            {
                cost: null,
                service: null,
                estimatedDeliveryStart: null,
                estimatedDeliveryEnd: null
            }
        ]
    };

    assert.deepEqual(validateOffer(offer), []);
});

test("rejects a shipping entry that is not an object", () => {
    const offer = {
        ...validOffer,
        shipping: ["Standard Shipping"]
    };

    assert.ok(
            validateOffer(offer).includes(
            "Shipping entry must be an object."
            )
            );
});

test("rejects an invalid shipping cost", () => {
    const offer = {
        ...validOffer,
        shipping: [
            {
                cost: {
                    amount: "invalid",
                    currency: "USD"
                },
                service: "Standard Shipping",
                estimatedDeliveryStart: null,
                estimatedDeliveryEnd: null
            }
        ]
    };

    assert.ok(
            validateOffer(offer).includes(
            "Shipping cost has an invalid structure."
            )
            );
});

test("rejects an empty shipping service", () => {
    const offer = {
        ...validOffer,
        shipping: [
            {
                cost: null,
                service: "",
                estimatedDeliveryStart: null,
                estimatedDeliveryEnd: null
            }
        ]
    };

    assert.ok(
            validateOffer(offer).includes(
            "Shipping service must be a non-empty string or null."
            )
            );
});

test("rejects an invalid shipping delivery date", () => {
    const offer = {
        ...validOffer,
        shipping: [
            {
                cost: null,
                service: "Standard Shipping",
                estimatedDeliveryStart: "2026-12-10",
                estimatedDeliveryEnd: null
            }
        ]
    };

    assert.ok(
            validateOffer(offer).includes(
            "Shipping delivery dates must be valid ISO 8601 date-times or null."
            )
            );
});

test("accepts valid Offer update timestamps", () => {
    const offer = {
        ...validOffer,
        lastUpdated: "2026-12-04T17:00:00Z"
    };

    assert.deepEqual(validateOffer(offer), []);
});

test("rejects a missing Offer update timestamp", () => {
    const offer = {
        ...validOffer,
        lastUpdated: undefined
    };

    assert.ok(
            validateOffer(offer).includes(
            "Offer update timestamp must be a valid ISO 8601 date-time."
            )
            );
});

test("rejects an Offer timestamp without a timezone", () => {
    const offer = {
        ...validOffer,
        lastUpdated: "2026-12-04T17:00:00"
    };

    assert.ok(
            validateOffer(offer).includes(
            "Offer update timestamp must be a valid ISO 8601 date-time."
            )
            );
});

test("rejects an impossible Offer update date", () => {
    const offer = {
        ...validOffer,
        lastUpdated: "2026-02-30T17:00:00Z"
    };

    assert.ok(
            validateOffer(offer).includes(
            "Offer update timestamp must be a valid ISO 8601 date-time."
            )
            );
});