
import test from "node:test";
import assert from "node:assert/strict";

import {
assertPersistenceEligible
        } from "../policies/catalogue-persistence-policy.js";

const platformActor = {
    id: "dpbennett",
    type: "platform"
};

const merchantActor = {
    id: "merchant-123",
    type: "merchant"
};

test("allows an identified first-party source for the platform", () => {
    assert.equal(
            assertPersistenceEligible({
                type: "first_party",
                owner: "dpbennett"
            }, platformActor),
            true
            );
});

test("rejects first-party persistence without an authenticated actor", () => {
    assert.throws(
            () => assertPersistenceEligible({
            type: "first_party",
            owner: "dpbennett"
        }),
            /authenticated DPB&A platform actor/
            );
});

test("rejects first-party persistence by a merchant", () => {
    assert.throws(
            () => assertPersistenceEligible({
            type: "first_party",
            owner: "dpbennett"
        }, merchantActor),
            /authenticated DPB&A platform actor/
            );
});

test("rejects first-party persistence by an unauthorized platform identity", () => {
    assert.throws(
            () => assertPersistenceEligible({
            type: "first_party",
            owner: "dpbennett"
        }, {
            id: "another-platform",
            type: "platform"
        }),
            /authenticated DPB&A platform actor/
            );
});

test("allows an independent source with confirmed usage rights", () => {
    assert.equal(
            assertPersistenceEligible({
                type: "independent",
                reference: "supplier-catalogue-2026",
                usageRightsConfirmed: true
            }),
            true
            );
});

test("allows a merchant-owned source for its authenticated merchant", () => {
    assert.equal(
            assertPersistenceEligible({
                type: "merchant_owned",
                ownerId: "merchant-123"
            }, merchantActor),
            true
            );
});

test("rejects merchant-owned sources without an authenticated actor", () => {
    assert.throws(
            () => assertPersistenceEligible({
            type: "merchant_owned",
            ownerId: "merchant-123"
        }),
            /authenticated merchant/
            );
});

test("rejects merchant-owned sources for a platform actor", () => {
    assert.throws(
            () => assertPersistenceEligible({
            type: "merchant_owned",
            ownerId: "merchant-123"
        }, platformActor),
            /authenticated merchant/
            );
});

test("rejects merchant-owned sources belonging to another merchant", () => {
    assert.throws(
            () => assertPersistenceEligible({
            type: "merchant_owned",
            ownerId: "merchant-456"
        }, merchantActor),
            /must match the authenticated merchant/
            );
});

test("rejects merchant-owned sources without an owner ID", () => {
    assert.throws(
            () => assertPersistenceEligible({
            type: "merchant_owned"
        }, merchantActor),
            /identified merchant owner/
            );
});

test("rejects merchant actor IDs with surrounding whitespace", () => {
    assert.throws(
            () => assertPersistenceEligible({
            type: "merchant_owned",
            ownerId: "merchant-123"
        }, {
            id: " merchant-123 ",
            type: "merchant"
        }),
            /authenticated merchant/
            );
});

test("rejects missing source information", () => {
    assert.throws(
            () => assertPersistenceEligible(null),
            /source information is required/
            );
});

test("rejects an unknown source type", () => {
    assert.throws(
            () => assertPersistenceEligible({
            type: "unknown"
        }),
            /not authorized/
            );
});

test("rejects eBay-derived data", () => {
    assert.throws(
            () => assertPersistenceEligible({
            type: "ebay"
        }),
            /cannot be persisted/
            );
});

test("rejects first-party sources without an owner", () => {
    assert.throws(
            () => assertPersistenceEligible({
            type: "first_party"
        }),
            /identified owner/
            );
});

test("rejects independent sources without a reference", () => {
    assert.throws(
            () => assertPersistenceEligible({
            type: "independent",
            usageRightsConfirmed: true
        }),
            /source reference/
            );
});

test("rejects independent sources without confirmed usage rights", () => {
    assert.throws(
            () => assertPersistenceEligible({
            type: "independent",
            reference: "supplier-catalogue-2026",
            usageRightsConfirmed: false
        }),
            /usage rights must be confirmed/
            );
});

test("rejects an unrecognized first-party owner", () => {
    assert.throws(
            () => assertPersistenceEligible({
            type: "first_party",
            owner: "unknown-company"
        }, platformActor),
            /owner is not authorized/
            );
});

test("accepts the registered owner case-insensitively", () => {
    assert.equal(
            assertPersistenceEligible({
                type: "first_party",
                owner: "DPBENNETT"
            }, platformActor),
            true
            );
});

test("rejects an empty first-party owner", () => {
    assert.throws(
            () => assertPersistenceEligible({
            type: "first_party",
            owner: "   "
        }),
            /identified owner/
            );
});
