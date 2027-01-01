"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const {
    confirmProductionProject,
    parseArgs,
    resolveMode,
    runProvisioning
} = require("./provision-admin");

function validArgs(extra = []) {
    return [
        "grant",
        "--uid", "user-123",
        "--project", "adassa-store-dfdd1",
        "--operator", "operator@example.test",
        "--reason", "Approved initial administrator",
        ...extra
    ];
}

test("parses required provisioning arguments", () => {
    const options = parseArgs(validArgs(["--emulator"]));
    assert.equal(options.action, "grant");
    assert.equal(options.uid, "user-123");
    assert.equal(options.project, "adassa-store-dfdd1");
    assert.equal(options.emulator, true);
});

test("rejects missing required arguments", () => {
    assert.throws(() => parseArgs(["grant"]), /--uid value is required/);
});

test("rejects unknown and duplicate options", () => {
    assert.throws(
        () => parseArgs(validArgs(["--unexpected"])),
        /Unknown option/
    );
    assert.throws(
        () => parseArgs(validArgs(["--emulator", "--emulator"])),
        /Duplicate option/
    );
});

test("requires an Auth emulator in emulator mode", () => {
    assert.throws(
        () => resolveMode(parseArgs(validArgs(["--emulator"])), {}),
        /FIREBASE_AUTH_EMULATOR_HOST/
    );
});

test("accepts an explicitly selected local Auth emulator", () => {
    assert.equal(
        resolveMode(parseArgs(validArgs(["--emulator"])), {
            FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099"
        }),
        "emulator"
    );
});

test("rejects a non-local emulator host", () => {
    assert.throws(
        () => resolveMode(parseArgs(validArgs(["--emulator"])), {
            FIREBASE_AUTH_EMULATOR_HOST: "auth.example.com:9099"
        }),
        /restricted to a local Auth emulator/
    );
});

test("refuses implicit production mode", () => {
    assert.throws(
        () => resolveMode(parseArgs(validArgs()), {}),
        /--confirm-production/
    );
});

test("refuses production mode when emulator environment is present", () => {
    assert.throws(
        () => resolveMode(parseArgs(validArgs(["--confirm-production"])), {
            FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099"
        }),
        /Auth emulator environment detected/
    );
});

test("requires exact production project confirmation", async () => {
    await assert.rejects(
        confirmProductionProject(
            "adassa-store-dfdd1",
            async () => "another-project"
        ),
        /did not match; no changes made/
    );

    await assert.doesNotReject(
        confirmProductionProject(
            "adassa-store-dfdd1",
            async () => "adassa-store-dfdd1"
        )
    );
});

test("writes a structured operational record after successful provisioning", async () => {
    const writes = [];
    const auth = {
        async getUser(uid) {
            return {uid, customClaims: {role: "customer"}};
        },
        async setCustomUserClaims() {}
    };

    const options = parseArgs(validArgs(["--emulator"]));

    const record = await runProvisioning({
        auth,
        options,
        mode: "emulator",
        write: value => writes.push(value),
        now: () => new Date("2026-12-22T17:00:00.000Z")
    });

    assert.equal(record.operator, "operator@example.test");
    assert.equal(record.reason, "Approved initial administrator");
    assert.equal(record.projectId, "adassa-store-dfdd1");
    assert.equal(record.changed, true);
    assert.equal(writes.length, 1);
    assert.equal(
        JSON.parse(writes[0]).event,
        "firebase_admin_claim_provisioning"
    );
});
