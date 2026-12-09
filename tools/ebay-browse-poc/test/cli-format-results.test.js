import test from "node:test";
import assert from "node:assert/strict";

import {
formatProductEntry,
        formatSearchResults
        } from "../cli/format-results.js";


function createEntry() {
    return {
        product: {
            id: "product-1",
            title: "Wireless Mouse",
            subtitle: "Ergonomic wireless mouse",
            description: "A sample wireless mouse.",
            brand: "Example Brand",
            category: {
                id: "123",
                name: "Computer Accessories"
            },
            identifiers: {
                gtin: "1234567890123",
                mpn: null,
                upc: null,
                ean: null,
                isbn: null
            },
            images: {
                primary: "https://example.com/mouse.jpg",
                gallery: [
                    "https://example.com/mouse.jpg",
                    "https://example.com/mouse-side.jpg"
                ]
            },
            createdAt: "2026-12-04T15:30:00.000Z",
            updatedAt: "2026-12-04T10:30:00-05:00"
        },
        offer: {
            id: "offer-1",
            provider: "ebay",
            offerType: "affiliate",
            marketplace: "EBAY_US",
            price: {
                amount: "25.99",
                currency: "USD"
            },
            condition: "New",
            availability: {
                status: "in_stock",
                quantity: 10
            },
            seller: {
                id: "example-seller",
                name: null,
                location: "San Jose, CA, US"
            },
            shipping: [
                {
                    service: "STANDARD",
                    cost: {
                        amount: "5.00",
                        currency: "USD"
                    },
                    estimatedDeliveryStart:
                            "2026-12-10T00:00:00.000Z",
                    estimatedDeliveryEnd:
                            "2026-12-15T00:00:00.000Z"
                }
            ],
            lastUpdated: "2026-12-04T17:00:00Z",
            purchaseUrl: "https://example.com/affiliate"
        }
    };
}


test("formats a complete Product and Offer", () => {
    const output = formatProductEntry(createEntry(), 1);

    assert.match(output, /PRODUCT 1/);
    assert.match(output, /Wireless Mouse/);
    assert.match(output, /Example Brand/);
    assert.match(output, /Computer Accessories/);
    assert.match(output, /25\.99 USD/);
    assert.match(output, /Condition: New/);
    assert.match(output, /In Stock \(10 available\)/);
    assert.match(output, /example-seller/);
    assert.match(output, /STANDARD/);
    assert.match(output, /5\.00 USD/);
    assert.match(output, /https:\/\/example\.com\/affiliate/);
});

test("formats shipping delivery dates without time components", () => {
    const output = formatProductEntry(createEntry());

    assert.match(
            output,
            /Estimated delivery: 10 Dec 2026 to 15 Dec 2026/
            );
});


test("formats shipping delivery dates consistently in UTC", () => {
    const entry = createEntry();

    entry.offer.shipping[0].estimatedDeliveryStart =
            "2026-12-10T23:30:00-05:00";

    entry.offer.shipping[0].estimatedDeliveryEnd =
            "2026-12-15T08:00:00Z";

    const output = formatProductEntry(entry);

    assert.match(
            output,
            /Estimated delivery: 11 Dec 2026 to 15 Dec 2026/
            );
});


test("handles missing and malformed shipping delivery dates", () => {
    const entry = createEntry();

    entry.offer.shipping[0].estimatedDeliveryStart =
            "not-a-date";

    entry.offer.shipping[0].estimatedDeliveryEnd =
            "2026-12-15T08:00:00Z";

    let output = formatProductEntry(entry);

    assert.match(
            output,
            /Estimated delivery: 15 Dec 2026/
            );

    entry.offer.shipping[0].estimatedDeliveryEnd =
            "2026-02-30T08:00:00Z";

    output = formatProductEntry(entry);

    assert.match(
            output,
            /Estimated delivery: Not supplied/
            );
});

test("formats Product and Offer timestamps in UTC", () => {
    const output = formatProductEntry(createEntry());

    assert.match(
            output,
            /Product Record Created: 04 Dec 2026, 15:30:00 UTC/
            );

    assert.match(
            output,
            /Product Record Updated: 04 Dec 2026, 15:30:00 UTC/
            );

    assert.match(
            output,
            /Offer Record Updated: 04 Dec 2026, 17:00:00 UTC/
            );
});


test("formats missing optional fields safely", () => {
    const output = formatProductEntry({
        product: {
            id: "product-2",
            title: "Basic Product"
        },
        offer: {
            id: "offer-2",
            provider: "example",
            availability: {
                status: "unknown",
                quantity: null
            }
        }
    });

    assert.match(output, /Basic Product/);
    assert.match(output, /Brand: Not supplied/);
    assert.match(output, /Price: Not supplied/);
    assert.match(output, /Condition: Not supplied/);
    assert.match(output, /Availability: Unknown/);
    assert.match(output, /Seller: Not supplied/);
    assert.match(output, /Shipping:\nNot supplied/);
    assert.match(
            output,
            /Purchase URL:\n\s+NOT RETURNED/
            );

    assert.match(
            output,
            /Product Record Created: Not supplied/
            );

    assert.match(
            output,
            /Product Record Updated: Not supplied/
            );

    assert.match(
            output,
            /Offer Record Updated: Not supplied/
            );
});


test("formats malformed timestamps as Not supplied", () => {
    const invalidTimestamps = [
        "not-a-date",
        "04/12/2026",
        "2026-02-30T15:30:00.000Z",
        "2026-12-04T15:30:00",
        "2026-12-04T25:30:00Z",
        "2026-12-04T15:60:00Z",
        null,
        123
    ];

    for (const timestamp of invalidTimestamps) {
        const output = formatProductEntry({
            product: {
                createdAt: timestamp,
                updatedAt: timestamp
            },
            offer: {
                lastUpdated: timestamp
            }
        });
        assert.match(
                output,
                /Product Record Created: Not supplied/
                );

        assert.match(
                output,
                /Product Record Updated: Not supplied/
                );

        assert.match(
                output,
                /Offer Record Updated: Not supplied/
                );
    }
});


test("formats all canonical availability statuses", () => {
    const statuses = [
        ["in_stock", "In Stock"],
        ["out_of_stock", "Out of Stock"],
        ["preorder", "Pre-order"],
        ["unknown", "Unknown"]
    ];

    for (const [status, expected] of statuses) {
        const output = formatProductEntry({
            offer: {
                availability: {
                    status
                }
            }
        });
        assert.match(
                output,
                new RegExp(`Availability: ${expected}`)
                );
    }
});


test("formats invalid availability statuses as Unknown", () => {
    const invalidStatuses = [
        "available",
        "IN_STOCK",
        "",
        null,
        123,
        undefined,
        "toString"
    ];

    for (const status of invalidStatuses) {
        const output = formatProductEntry({
            offer: {
                availability: {
                    status
                }
            }
        });
        assert.match(output, /Availability: Unknown/);
    }
});


test("handles an invalid or missing Product/Offer entry safely", () => {
    const output = formatProductEntry(null, 1);

    assert.match(output, /Product ID: Not supplied/);
    assert.match(output, /Offer ID: Not supplied/);
    assert.match(output, /Gallery images: 0/);
});


test("handles malformed optional collections safely", () => {
    const output = formatProductEntry({
        product: {
            id: "product-3",
            title: "Product",
            identifiers: [],
            images: {
                gallery: "invalid"
            }
        },
        offer: {
            availability: [],
            shipping: "invalid",
            seller: []
        }
    });

    assert.match(output, /Identifiers: Not supplied/);
    assert.match(output, /Gallery images: 0/);
    assert.match(output, /Availability: Unknown/);
    assert.match(output, /Seller: Not supplied/);
    assert.match(output, /Shipping:\nNot supplied/);
});


test("formats search results with products", () => {
    const output = formatSearchResults({
        query: "wireless mouse",
        provider: "ebay",
        total: 25,
        products: [
            createEntry()
        ]
    });

    assert.match(output, /Search query: wireless mouse/);
    assert.match(output, /Provider: ebay/);
    assert.match(output, /Total results: 25/);
    assert.match(output, /Results returned: 1/);
    assert.match(output, /PRODUCT 1/);
    assert.match(output, /Wireless Mouse/);
    assert.match(output, /DISCOVERY COMPLETED/);
});


test("formats empty search results", () => {
    const output = formatSearchResults({
        query: "unavailable product",
        provider: "ebay",
        total: 0,
        products: []
    });

    assert.match(output, /Total results: 0/);
    assert.match(output, /Results returned: 0/);
    assert.match(
            output,
            /No products were returned for this search/
            );
});


test("rejects an invalid search result", () => {
    assert.throws(
            () => formatSearchResults(null),
            /valid product search result/
            );

    assert.throws(
            () => formatSearchResults({
            query: "mouse",
            provider: "ebay",
            products: {}
        }),
            /products must be an array/
            );
});

test("displays the purchase URL on a separate indented line", () => {
    const output = formatProductEntry(createEntry());

    assert.match(
            output,
            /Purchase URL:\n\s+https:\/\/example\.com\/affiliate/
            );
});