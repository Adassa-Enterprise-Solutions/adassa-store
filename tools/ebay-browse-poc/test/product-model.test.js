
import test from "node:test";
import assert from "node:assert/strict";

import { mapEbayListing } from "../product-model.js";
import { validateProduct } from "../schemas/product-schema.js";
import { validateOffer } from "../schemas/offer-schema.js";

test("maps an eBay listing into a valid Product and Offer", () => {
    const item = {
        itemId: "v1|123456789|0",
        title: "Wireless Mouse",
        brand: "Example Brand",
        gtin: ["1234567890123"],
        categories: [
            {
                categoryId: "123",
                categoryName: "Computer Accessories"
            }
        ],
        image: {
            imageUrl: "https://example.com/mouse.jpg"
        },
        additionalImages: [
            {imageUrl: "https://example.com/mouse-side.jpg"},
            {imageUrl: "https://example.com/mouse.jpg"}
        ],
        price: {
            value: "25.99",
            currency: "USD"
        },
        condition: "New",
        conditionId: "1000",
        itemAffiliateWebUrl: "https://example.com/affiliate",
        seller: {
            username: "example-seller",
            feedbackScore: 1000,
            feedbackPercentage: "99.5"
        },
        itemLocation: {
            city: "San Jose",
            stateOrProvince: "CA",
            country: "US"
        }
    };

    const {product, offer} = mapEbayListing(item);

    assert.deepEqual(validateProduct(product), []);
    assert.deepEqual(validateOffer(offer), []);

    assert.equal(product.id, "ebay:v1|123456789|0");
    assert.equal(product.title, "Wireless Mouse");
    assert.equal(product.brand, "Example Brand");
    assert.equal(product.identifiers.gtin, "1234567890123");

    assert.equal(product.images.gallery.length, 2);
    assert.equal(
            product.images.primary,
            "https://example.com/mouse.jpg"
            );

    assert.equal(offer.productId, product.id);
    assert.equal(offer.provider, "ebay");
    assert.deepEqual(offer.price, {
        amount: "25.99",
        currency: "USD"
    });
    assert.equal(offer.condition, "New");
    assert.deepEqual(offer.seller, {
        id: "example-seller",
        name: null,
        location: "San Jose, CA, US"
    });

    assert.deepEqual(offer.providerData.ebay.seller, {
        username: "example-seller",
        feedbackScore: 1000,
        feedbackPercentage: "99.5"
    });

    assert.deepEqual(offer.providerData.ebay.itemLocation, {
        city: "San Jose",
        region: "CA",
        country: "US"
    });
    assert.equal(offer.providerData.ebay.conditionId, "1000");
    assert.equal(
            offer.purchaseUrl,
            "https://example.com/affiliate"
            );
});

test("handles missing optional arrays", () => {
    const item = {
        itemId: "v1|missing-arrays|0",
        title: "Basic Product"
    };

    const {product, offer} = mapEbayListing(item);

    assert.deepEqual(validateProduct(product), []);
    assert.deepEqual(validateOffer(offer), []);
    assert.deepEqual(product.images.gallery, []);
    assert.equal(product.images.primary, null);
    assert.deepEqual(offer.shipping, []);
    assert.deepEqual(offer.providerData.ebay.buyingOptions, []);
    assert.equal(offer.seller, null);
    assert.equal(offer.providerData.ebay.seller, null);
    assert.equal(offer.providerData.ebay.itemLocation, null);
});

test("handles an invalid seller array safely", () => {
    const item = {
        itemId: "v1|invalid-seller|0",
        title: "Product with Invalid Seller",
        seller: [
            {
                username: "unexpected-seller"
            }
        ]
    };

    const {product, offer} = mapEbayListing(item);

    assert.deepEqual(validateProduct(product), []);
    assert.deepEqual(validateOffer(offer), []);
    assert.equal(offer.seller, null);
    assert.equal(offer.providerData.ebay.seller, null);
});

test("handles a seller without a usable username", () => {
    const item = {
        itemId: "v1|missing-seller-username|0",
        title: "Product with Incomplete Seller",
        seller: {
            feedbackScore: 500,
            feedbackPercentage: "98.5"
        }
    };

    const {product, offer} = mapEbayListing(item);

    assert.deepEqual(validateProduct(product), []);
    assert.deepEqual(validateOffer(offer), []);

    assert.equal(offer.seller, null);

    assert.deepEqual(offer.providerData.ebay.seller, {
        username: null,
        feedbackScore: 500,
        feedbackPercentage: "98.5"
    });
});

test("handles null entries in optional arrays", () => {
    const item = {
        itemId: "v1|null-entries|0",
        title: "Product with Null Entries",
        additionalImages: [
            null,
            {imageUrl: "https://example.com/image.jpg"}
        ],
        categories: [null],
        shippingOptions: [null]
    };

    const {product, offer} = mapEbayListing(item);

    assert.deepEqual(validateProduct(product), []);
    assert.deepEqual(validateOffer(offer), []);
    assert.deepEqual(product.images.gallery, [
        "https://example.com/image.jpg"
    ]);
    assert.equal(product.category, null);
    assert.deepEqual(offer.shipping, []);
});

test("rejects invalid optional price data safely", () => {
    const item = {
        itemId: "v1|invalid-price|0",
        title: "Product with Invalid Price",
        price: {
            value: "not-a-price",
            currency: "USD"
        }
    };

    const {product, offer} = mapEbayListing(item);

    assert.deepEqual(validateProduct(product), []);
    assert.deepEqual(validateOffer(offer), []);
    assert.equal(offer.price, null);
});


test("rejects prices with more than four decimal places", () => {
    const {offer} = mapEbayListing({
        itemId: "v1|excess-precision|0",
        title: "Product",
        price: {
            value: "12.12345",
            currency: "USD"
        }
    });

    assert.equal(offer.price, null);
    assert.deepEqual(validateOffer(offer), []);
});

test("rejects zero prices", () => {
    const {offer} = mapEbayListing({
        itemId: "v1|zero-price|0",
        title: "Product",
        price: {
            value: "0",
            currency: "USD"
        }
    });

    assert.equal(offer.price, null);
    assert.deepEqual(validateOffer(offer), []);
});

test("rejects unsupported currencies", () => {
    const {offer} = mapEbayListing({
        itemId: "v1|unsupported-currency|0",
        title: "Product",
        price: {
            value: "12.50",
            currency: "XYZ"
        }
    });

    assert.equal(offer.price, null);
    assert.deepEqual(validateOffer(offer), []);
});

test("omits incomplete category information", () => {
    const {product} = mapEbayListing({
        itemId: "v1|incomplete-category|0",
        title: "Product",
        categories: [
            {
                categoryName: "Computer Accessories"
            }
        ]
    });

    assert.equal(product.category, null);
    assert.deepEqual(validateProduct(product), []);
});

test("maps category information from a detailed eBay response", () => {
    const {product} = mapEbayListing({
        itemId: "v1|detail-category|0",
        title: "Wireless Mouse",
        categoryId: "23160",
        categoryPath:
                "Computers/Tablets & Networking|Keyboards, Mice & Pointers|Mice, Trackballs & Touchpads"
    });

    assert.deepEqual(product.category, {
        id: "23160",
        name: "Mice, Trackballs & Touchpads"
    });

    assert.deepEqual(validateProduct(product), []);
});

test("prefers valid search-summary categories over detail fallback", () => {
    const {product} = mapEbayListing({
        itemId: "v1|summary-category|0",
        title: "Wireless Mouse",
        categories: [
            {
                categoryId: "123",
                categoryName: "Computer Accessories"
            }
        ],
        categoryId: "23160",
        categoryPath:
                "Computers/Tablets & Networking|Mice, Trackballs & Touchpads"
    });

    assert.deepEqual(product.category, {
        id: "123",
        name: "Computer Accessories"
    });

    assert.deepEqual(validateProduct(product), []);
});

test("ignores malformed detail category paths", () => {
    const {product} = mapEbayListing({
        itemId: "v1|invalid-detail-category|0",
        title: "Wireless Mouse",
        categoryId: "23160",
        categoryPath: " | "
    });

    assert.equal(product.category, null);
    assert.deepEqual(validateProduct(product), []);
});

test("excludes HTTP and malformed image URLs", () => {
    const {product} = mapEbayListing({
        itemId: "v1|invalid-images|0",
        title: "Product",
        image: {
            imageUrl: "http://example.com/image.jpg"
        },
        additionalImages: [
            {imageUrl: "not-a-url"},
            {imageUrl: "javascript:alert(1)"},
            {imageUrl: "https://example.com/valid.jpg"}
        ]
    });

    assert.deepEqual(product.images.gallery, [
        "https://example.com/valid.jpg"
    ]);
    assert.equal(
            product.images.primary,
            "https://example.com/valid.jpg"
            );
    assert.deepEqual(validateProduct(product), []);
});

test("selects the first usable GTIN candidate", () => {
    const {product} = mapEbayListing({
        itemId: "v1|gtin-fallback|0",
        title: "Product",
        gtin: [
            "",
            null,
            "  ",
            "1234567890123"
        ]
    });

    assert.equal(
            product.identifiers.gtin,
            "1234567890123"
            );
    assert.deepEqual(validateProduct(product), []);
});

test("normalizes empty optional text fields to null", () => {
    const {product, offer} = mapEbayListing({
        itemId: "v1|empty-optional-text|0",
        title: "Product",
        brand: "   ",
        shortDescription: "",
        condition: "  ",
        conditionId: ""
    });

    assert.equal(product.brand, null);
    assert.equal(product.subtitle, null);
    assert.equal(offer.condition, null);
    assert.equal(
            offer.providerData.ebay.conditionId,
            null
            );
    assert.deepEqual(validateProduct(product), []);
    assert.deepEqual(validateOffer(offer), []);
});

test("omits invalid shipping delivery dates", () => {
    const {offer} = mapEbayListing({
        itemId: "v1|invalid-shipping-date|0",
        title: "Product",
        shippingOptions: [
            {
                shippingServiceCode: "STANDARD",
                minEstimatedDeliveryDate:
                        "not-a-date",
                maxEstimatedDeliveryDate:
                        "2026-12-20T12:00:00Z"
            }
        ]
    });

    assert.equal(
            offer.shipping[0].estimatedDeliveryStart,
            null
            );
    assert.equal(
            offer.shipping[0].estimatedDeliveryEnd,
            "2026-12-20T12:00:00.000Z"
            );
    assert.deepEqual(validateOffer(offer), []);
});

test("rejects impossible shipping calendar dates", () => {
    const {offer} = mapEbayListing({
        itemId: "v1|impossible-shipping-date|0",
        title: "Product",
        shippingOptions: [
            {
                shippingServiceCode: "STANDARD",
                minEstimatedDeliveryDate:
                        "2026-02-30T10:00:00Z"
            }
        ]
    });

    assert.equal(
            offer.shipping[0].estimatedDeliveryStart,
            null
            );
    assert.deepEqual(validateOffer(offer), []);
});

test("uses the trimmed eBay item ID consistently", () => {
    const {product, offer} = mapEbayListing({
        itemId: "  v1|trimmed-item-id|0  ",
        title: "Product"
    });

    assert.equal(
            product.id,
            "ebay:v1|trimmed-item-id|0"
            );
    assert.equal(
            offer.id,
            "ebay:v1|trimmed-item-id|0:offer"
            );
    assert.equal(
            offer.externalProductId,
            "v1|trimmed-item-id|0"
            );
    assert.equal(
            offer.providerData.ebay.itemId,
            "v1|trimmed-item-id|0"
            );
    assert.equal(offer.productId, product.id);
    assert.deepEqual(validateProduct(product), []);
    assert.deepEqual(validateOffer(offer), []);
});

test("rejects listings with a missing or blank item ID", () => {
    for (const itemId of [undefined, null, "", "   "]) {
        assert.throws(
                () => mapEbayListing({
                itemId,
                title: "Product"
            }),
                /itemId is required/
                );
    }
});

test("rejects listings with a missing or blank title", () => {
    for (const title of [undefined, null, "", "   "]) {
        assert.throws(
                () => mapEbayListing({
                itemId: "v1|missing-title|0",
                title
            }),
                /title is required/
                );
    }
});


test("extracts brand from eBay localized listing aspects", () => {
    const {product} = mapEbayListing({
        itemId: "v1|aspect-brand|0",
        title: "Wireless Mouse",
        localizedAspects: [
            {name: "Colour", value: "Blue"},
            {name: "Brand", value: "Unbranded"},
            {name: "Type", value: "Mini Mouse"}
        ]
    });

    assert.equal(product.brand, "Unbranded");
    assert.deepEqual(validateProduct(product), []);
});

test("prefers direct brand over localized listing aspects", () => {
    const {product} = mapEbayListing({
        itemId: "v1|direct-brand|0",
        title: "Wireless Mouse",
        brand: "Example Brand",
        localizedAspects: [
            {name: "Brand", value: "Other Brand"}
        ]
    });

    assert.equal(product.brand, "Example Brand");
    assert.deepEqual(validateProduct(product), []);
});

test("matches localized Brand aspect names case-insensitively", () => {
    const {product} = mapEbayListing({
        itemId: "v1|case-insensitive-brand|0",
        title: "Wireless Mouse",
        localizedAspects: [
            {name: "colour", value: "Blue"},
            {name: "bRaNd", value: "Example Brand"}
        ]
    });

    assert.equal(product.brand, "Example Brand");
    assert.deepEqual(validateProduct(product), []);
});

test("uses the first usable Brand aspect", () => {
    const {product} = mapEbayListing({
        itemId: "v1|first-usable-brand|0",
        title: "Wireless Mouse",
        localizedAspects: [
            {name: "Brand", value: "   "},
            {name: "Brand", value: "Example Brand"},
            {name: "Brand", value: "Another Brand"}
        ]
    });

    assert.equal(product.brand, "Example Brand");
    assert.deepEqual(validateProduct(product), []);
});

test("handles malformed localized listing aspects safely", () => {
    const {product} = mapEbayListing({
        itemId: "v1|malformed-aspects|0",
        title: "Wireless Mouse",
        localizedAspects: [
            null,
            "Brand",
            [],
            {name: "Brand", value: ""},
            {name: "Colour", value: "Blue"}
        ]
    });

    assert.equal(product.brand, null);
    assert.deepEqual(validateProduct(product), []);
});

test("falls back to localized Brand aspect when direct brand is blank", () => {
    const {product} = mapEbayListing({
        itemId: "v1|blank-direct-brand|0",
        title: "Wireless Mouse",
        brand: "   ",
        localizedAspects: [
            {name: "Brand", value: "Example Brand"}
        ]
    });

    assert.equal(product.brand, "Example Brand");
    assert.deepEqual(validateProduct(product), []);
});
