"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const {
    MAX_CUSTOM_CLAIMS_BYTES,
    setAdminClaim,
    validateUid
} = require("./admin-provisioning");

function createFakeAuth(customClaims = {}) {
    const calls = [];

    return {
        calls,
        async getUser(uid) {
            calls.push({method: "getUser", uid});
            return {uid, customClaims};
        },
        async setCustomUserClaims(uid, claims) {
            calls.push({
                method: "setCustomUserClaims",
                uid,
                claims
            });
        }
    };
}

test("grants admin claim while preserving unrelated claims", async () => {
    const auth = createFakeAuth({
        customer: true,
        role: "merchant",
        region: "JM"
    });

    const result = await setAdminClaim({
        auth,
        uid: "user-123",
        action: "grant"
    });

    assert.deepEqual(result, {
        uid: "user-123",
        action: "grant",
        changed: true,
        previousAdmin: false,
        admin: true
    });

    assert.deepEqual(auth.calls[1], {
        method: "setCustomUserClaims",
        uid: "user-123",
        claims: {
            customer: true,
            role: "merchant",
            region: "JM",
            admin: true
        }
    });
});

test("revokes admin claim while preserving unrelated claims", async () => {
    const auth = createFakeAuth({
        admin: true,
        role: "merchant",
        customer: true
    });

    const result = await setAdminClaim({
        auth,
        uid: "user-456",
        action: "revoke"
    });

    assert.equal(result.changed, true);
    assert.equal(result.previousAdmin, true);
    assert.equal(result.admin, false);

    assert.deepEqual(auth.calls[1], {
        method: "setCustomUserClaims",
        uid: "user-456",
        claims: {
            role: "merchant",
            customer: true
        }
    });
});

test("does not write when admin is already granted", async () => {
    const auth = createFakeAuth({admin: true, role: "customer"});

    const result = await setAdminClaim({
        auth,
        uid: "user-789",
        action: "grant"
    });

    assert.equal(result.changed, false);
    assert.equal(auth.calls.length, 1);
});

test("does not write when admin claim is already absent", async () => {
    const auth = createFakeAuth({role: "customer"});

    const result = await setAdminClaim({
        auth,
        uid: "user-789",
        action: "revoke"
    });

    assert.equal(result.changed, false);
    assert.equal(auth.calls.length, 1);
});

test("rejects an invalid action", async () => {
    const auth = createFakeAuth();

    await assert.rejects(
        setAdminClaim({auth, uid: "user-123", action: "delete"}),
        /Action must be/
    );
});

test("rejects invalid UIDs", () => {
    for (const uid of ["", " user-123", "user-123 ", "x".repeat(129), null]) {
        assert.throws(() => validateUid(uid), /valid Firebase Authentication UID/);
    }
});

test("rejects a claims payload exceeding the Firebase limit", async () => {
    const auth = createFakeAuth({
        description: "x".repeat(MAX_CUSTOM_CLAIMS_BYTES)
    });

    await assert.rejects(
        setAdminClaim({auth, uid: "user-123", action: "grant"}),
        /exceed the 1000-byte limit/
    );

    assert.equal(auth.calls.length, 1);
});

test("propagates errors when the target UID does not exist", async () => {
    const auth = {
        async getUser() {
            throw new Error("User not found");
        },
        async setCustomUserClaims() {
            assert.fail("Claims must not be changed.");
        }
    };

    await assert.rejects(
        setAdminClaim({auth, uid: "missing-user", action: "grant"}),
        /User not found/
    );
});
