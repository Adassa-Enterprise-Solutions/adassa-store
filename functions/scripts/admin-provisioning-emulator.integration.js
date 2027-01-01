"use strict";

const assert = require("node:assert/strict");
const {spawnSync} = require("node:child_process");
const path = require("node:path");

const {initializeApp, deleteApp} = require("firebase-admin/app");
const {getAuth} = require("firebase-admin/auth");

const PROJECT_ID = "adassa-store-dfdd1";
const EXPECTED_EMULATOR = "127.0.0.1:9099";

async function main() {
    if (process.env.FIREBASE_AUTH_EMULATOR_HOST !== EXPECTED_EMULATOR) {
        throw new Error(
            `Refusing to run: FIREBASE_AUTH_EMULATOR_HOST must be ${EXPECTED_EMULATOR}.`
        );
    }

    const app = initializeApp(
        {projectId: PROJECT_ID},
        "admin-provisioning-integration-test"
    );

    const auth = getAuth(app);
    const uid = `adassa-admin-test-${Date.now()}`;

    const cliPath = path.join(__dirname, "provision-admin.js");

    function runCli(action, reason) {
        const result = spawnSync(
            process.execPath,
            [
                cliPath,
                action,
                "--uid", uid,
                "--project", PROJECT_ID,
                "--operator", "Local emulator integration test",
                "--reason", reason,
                "--emulator"
            ],
            {
                encoding: "utf8",
                env: process.env
            }
        );

        if (result.stdout) process.stdout.write(result.stdout);
        if (result.stderr) process.stderr.write(result.stderr);

        assert.equal(
            result.status,
            0,
            `${action} command failed with status ${result.status}`
        );

        return JSON.parse(result.stdout.trim());
    }

    let accountCreated = false;

    try {
        console.log("Creating temporary Auth emulator account...");

        await auth.createUser({uid});
        accountCreated = true;

        await auth.setCustomUserClaims(uid, {
            role: "customer",
            integrationTest: true
        });

        console.log("PASS: Temporary account created with initial claims.");

        console.log("\nGranting administrator claim...");
        const grantRecord = runCli(
            "grant",
            "Integration test: grant administrator claim"
        );

        assert.equal(grantRecord.changed, true);
        assert.equal(grantRecord.admin, true);

        let user = await auth.getUser(uid);

        assert.deepEqual(user.customClaims, {
            role: "customer",
            integrationTest: true,
            admin: true
        });

        console.log("PASS: Admin claim granted and existing claims preserved.");

        console.log("\nRevoking administrator claim...");
        const revokeRecord = runCli(
            "revoke",
            "Integration test: revoke administrator claim"
        );

        assert.equal(revokeRecord.changed, true);
        assert.equal(revokeRecord.admin, false);

        user = await auth.getUser(uid);

        assert.deepEqual(user.customClaims, {
            role: "customer",
            integrationTest: true
        });

        console.log("PASS: Admin claim revoked and existing claims preserved.");

        console.log("\nPASS: Emulator provisioning integration test completed.");
    } finally {
        if (accountCreated) {
            await auth.deleteUser(uid);
            console.log("PASS: Temporary test account deleted.");
        }

        await deleteApp(app);
    }
}

main().catch(error => {
    console.error("FAIL:", error.message);
    process.exitCode = 1;
});
