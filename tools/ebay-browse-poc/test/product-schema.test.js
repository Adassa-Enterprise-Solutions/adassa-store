
import test from "node:test";
import assert from "node:assert/strict";
import { createProduct } from "../models/product.js";
import {
validateProduct,
        assertProduct
        } from "../schemas/product-schema.js";

const validProduct = createProduct({
    id: "dpb-farm:swordtail",
    title: "Swordtail Fish",
    description: "Ornamental freshwater fish.",
    category: {
        id: "ornamental-fish",
        name: "Ornamental Fish"
    },
    images: {
        primary: "/assets/images/swordtail.jpg",
        gallery: ["/assets/images/swordtail.jpg"]
    },
    status: "published"
});

test("accepts a valid product without a marketplace offer", () => {
    assert.deepEqual(validateProduct(validProduct), []);
    assert.equal(assertProduct(validProduct), validProduct);
});

test("accepts a product with no images", () => {
    const product = createProduct({
        id: "dpb-farm:guppy",
        title: "Guppy"
    });

    assert.deepEqual(validateProduct(product), []);
});

test("rejects a missing product title", () => {
    const product = {
        ...validProduct,
        title: null
    };

    assert.ok(
            validateProduct(product).includes(
            "Product title is required."
            )
            );
});

test("rejects duplicate gallery images", () => {
    const product = {
        ...validProduct,
        images: {
            primary: "/assets/images/swordtail.jpg",
            gallery: [
                "/assets/images/swordtail.jpg",
                "/assets/images/swordtail.jpg"
            ]
        }
    };

    assert.ok(
            validateProduct(product).includes(
            "Image gallery contains duplicate entries."
            )
            );
});

test("rejects an invalid product status", () => {
    const product = {
        ...validProduct,
        status: "available"
    };

    assert.ok(
            validateProduct(product).includes(
            "Product status is invalid."
            )
            );
});

test("assertProduct rejects invalid products", () => {
    const product = {
        ...validProduct,
        id: null
    };

    assert.throws(
            () => assertProduct(product),
            /Invalid product/
            );
});

test("accepts valid product identifiers", () => {
    const product = createProduct({
        ...validProduct,
        identifiers: {
            gtin: "1234567890123",
            mpn: "SW-001",
            upc: null,
            ean: null,
            isbn: null
        }
    });

    assert.deepEqual(validateProduct(product), []);
});

test("rejects an empty product identifier", () => {
    const product = {
        ...validProduct,
        identifiers: {
            ...validProduct.identifiers,
            gtin: ""
        }
    };

    assert.ok(
            validateProduct(product).includes(
            "Product identifier gtin must be a non-empty string or null."
            )
            );
});

test("rejects a category without an ID", () => {
    const product = {
        ...validProduct,
        category: {
            name: "Ornamental Fish"
        }
    };

    assert.ok(
            validateProduct(product).includes(
            "Product category ID is required."
            )
            );
});

test("accepts valid Product attributes with string and numeric values", () => {
    const product = {
        ...validProduct,
        attributes: [
            {
                name: "Species",
                value: "Xiphophorus hellerii"
            },
            {
                name: "Tank temperature",
                value: 25,
                unit: "°C"
            }
        ]
    };

    assert.deepEqual(validateProduct(product), []);
});

test("rejects an attribute without a name", () => {
    const product = {
        ...validProduct,
        attributes: [
            {
                value: "Red"
            }
        ]
    };

    assert.ok(
            validateProduct(product).includes(
            "Product attribute name is required."
            )
            );
});

test("rejects an invalid attribute value", () => {
    const product = {
        ...validProduct,
        attributes: [
            {
                name: "Weight",
                value: NaN
            }
        ]
    };

    assert.ok(
            validateProduct(product).includes(
            "Product attribute value must be a non-empty string or finite number."
            )
            );
});

test("rejects an empty attribute unit", () => {
    const product = {
        ...validProduct,
        attributes: [
            {
                name: "Tank temperature",
                value: 25,
                unit: ""
            }
        ]
    };

    assert.ok(
            validateProduct(product).includes(
            "Product attribute unit must be a non-empty string or null."
            )
            );
});

test("accepts root-relative and HTTPS image paths", () => {
    const product = {
        ...validProduct,
        images: {
            primary: "/assets/images/swordtail.jpg",
            gallery: [
                "/assets/images/swordtail.jpg",
                "https://example.com/swordtail.jpg"
            ]
        }
    };

    assert.deepEqual(validateProduct(product), []);
});

test("rejects an HTTP image URL", () => {
    const product = {
        ...validProduct,
        images: {
            primary: "http://example.com/swordtail.jpg",
            gallery: [
                "http://example.com/swordtail.jpg"
            ]
        }
    };

    assert.ok(
            validateProduct(product).includes(
            "Primary image must be a valid root-relative path or HTTPS URL."
            )
            );
});

test("rejects a relative image path without a leading slash", () => {
    const product = {
        ...validProduct,
        images: {
            primary: "assets/images/swordtail.jpg",
            gallery: [
                "assets/images/swordtail.jpg"
            ]
        }
    };

    assert.ok(
            validateProduct(product).includes(
            "Primary image must be a valid root-relative path or HTTPS URL."
            )
            );
});

test("rejects an invalid image gallery URL", () => {
    const product = {
        ...validProduct,
        images: {
            primary: "/assets/images/swordtail.jpg",
            gallery: [
                "/assets/images/swordtail.jpg",
                "http://example.com/another-fish.jpg"
            ]
        }
    };

    assert.ok(
            validateProduct(product).includes(
            "Image gallery contains an invalid entry."
            )
            );
});

test("accepts valid ISO 8601 timestamps with UTC and offsets", () => {
    const product = {
        ...validProduct,
        createdAt: "2026-12-04T15:30:00.000Z",
        updatedAt: "2026-12-04T10:30:00-05:00"
    };

    assert.deepEqual(validateProduct(product), []);
});

test("rejects a non-ISO product creation timestamp", () => {
    const product = {
        ...validProduct,
        createdAt: "04/12/2026"
    };

    assert.ok(
            validateProduct(product).includes(
            "Product creation timestamp must be a valid ISO 8601 date-time."
            )
            );
});

test("rejects an impossible product update timestamp", () => {
    const product = {
        ...validProduct,
        updatedAt: "2026-13-04T15:30:00.000Z"
    };

    assert.ok(
            validateProduct(product).includes(
            "Product update timestamp must be a valid ISO 8601 date-time."
            )
            );
});

test("rejects a timestamp without a timezone", () => {
    const product = {
        ...validProduct,
        createdAt: "2026-12-04T15:30:00"
    };

    assert.ok(
            validateProduct(product).includes(
            "Product creation timestamp must be a valid ISO 8601 date-time."
            )
            );
});

test("rejects an impossible calendar date", () => {
    const product = {
        ...validProduct,
        createdAt: "2026-02-30T15:30:00.000Z"
    };

    assert.ok(
            validateProduct(product).includes(
            "Product creation timestamp must be a valid ISO 8601 date-time."
            )
            );
});

test("rejects a timezone offset beyond 14 hours", () => {
    const product = {
        ...validProduct,
        updatedAt: "2026-12-04T15:30:00+15:00"
    };

    assert.ok(
            validateProduct(product).includes(
            "Product update timestamp must be a valid ISO 8601 date-time."
            )
            );
});