"use strict";

const {setAdminClaim} = require("./admin-provisioning");

const VALUE_OPTIONS = new Set([
    "--uid", "--project", "--operator", "--reason"
]);

function parseArgs(argv) {
    if (!Array.isArray(argv) || !argv.length) {
        throw new Error("Usage: provision-admin.js <grant|revoke> [options]");
    }

    const [action, ...tokens] = argv;
    if (!["grant", "revoke"].includes(action)) {
        throw new Error('Action must be "grant" or "revoke".');
    }

    const options = {action, emulator: false, confirmProduction: false};
    const seen = new Set();

    for (let i = 0; i < tokens.length; i += 1) {
        const token = tokens[i];

        if (token === "--emulator" || token === "--confirm-production") {
            if (seen.has(token)) throw new Error(`Duplicate option: ${token}`);
            seen.add(token);
            if (token === "--emulator") options.emulator = true;
            else options.confirmProduction = true;
            continue;
        }

        if (!VALUE_OPTIONS.has(token)) throw new Error(`Unknown option: ${token}`);
        if (seen.has(token)) throw new Error(`Duplicate option: ${token}`);

        const value = tokens[i + 1];
        if (typeof value !== "string" || !value || value.startsWith("--")) {
            throw new Error(`Option ${token} requires a value.`);
        }

        seen.add(token);
        options[token.slice(2)] = value;
        i += 1;
    }

    for (const key of ["uid", "project", "operator", "reason"]) {
        if (!options[key] || options[key].trim() !== options[key]) {
            throw new Error(`A non-empty --${key} value is required.`);
        }
    }

    if (options.operator.length > 200 || options.reason.length > 1000) {
        throw new Error("The operator or reason exceeds its permitted length.");
    }

    return options;
}

function resolveMode(options, env = process.env) {
    const host = env.FIREBASE_AUTH_EMULATOR_HOST;

    if (options.emulator) {
        if (!host) {
            throw new Error("Emulator mode requires FIREBASE_AUTH_EMULATOR_HOST.");
        }
        if (options.confirmProduction) {
            throw new Error("Production confirmation cannot be used in emulator mode.");
        }

        let hostname;
        try {
            hostname = new URL(`http://${host}`).hostname;
        } catch {
            throw new Error("FIREBASE_AUTH_EMULATOR_HOST is invalid.");
        }

        if (!["localhost", "127.0.0.1", "::1"].includes(hostname)) {
            throw new Error("Emulator mode is restricted to a local Auth emulator.");
        }
        return "emulator";
    }

    if (host) {
        throw new Error(
            "Auth emulator environment detected. Use --emulator explicitly or unset it."
        );
    }
    if (!options.confirmProduction) {
        throw new Error("Production mode requires --confirm-production.");
    }

    return "production";
}

async function confirmProductionProject(projectId, readConfirmation) {
    const answer = await readConfirmation(
        `Type the exact Firebase project ID (${projectId}) to continue: `
    );

    if (answer !== projectId) {
        throw new Error("Production project confirmation did not match; no changes made.");
    }
}

async function runProvisioning({
    auth,
    options,
    mode,
    write = process.stdout.write.bind(process.stdout),
    now = () => new Date()
}) {
    const result = await setAdminClaim({
        auth,
        uid: options.uid,
        action: options.action
    });

    const record = {
        event: "firebase_admin_claim_provisioning",
        timestamp: now().toISOString(),
        mode,
        projectId: options.project,
        operator: options.operator,
        reason: options.reason,
        uid: result.uid,
        action: result.action,
        changed: result.changed,
        previousAdmin: result.previousAdmin,
        admin: result.admin
    };

    write(`${JSON.stringify(record)}\n`);
    return record;
}

async function main(argv = process.argv.slice(2)) {
    let app;

    try {
        const options = parseArgs(argv);
        const mode = resolveMode(options);

        if (mode === "production") {
            const readline = require("node:readline/promises");
            const {stdin, stdout} = require("node:process");
            const terminal = readline.createInterface({input: stdin, output: stdout});

            try {
                await confirmProductionProject(
                    options.project,
                    message => terminal.question(message)
                );
            } finally {
                terminal.close();
            }
        }

        const {
            initializeApp,
            applicationDefault,
            deleteApp
        } = require("firebase-admin/app");
        const {getAuth} = require("firebase-admin/auth");

        const appOptions = {projectId: options.project};
        if (mode === "production") {
            appOptions.credential = applicationDefault();
        }

        app = initializeApp(appOptions, `admin-provisioning-${Date.now()}`);
        const auth = getAuth(app);

        console.error(
            `Preparing ${options.action} of admin claim for UID ${options.uid} ` +
            `in ${mode} project ${options.project}.`
        );

        await runProvisioning({auth, options, mode});
    } catch (error) {
        console.error(`Admin provisioning failed: ${error.message}`);
        process.exitCode = 1;
    } finally {
        if (app) {
            const {deleteApp} = require("firebase-admin/app");
            await deleteApp(app).catch(() => {});
        }
    }
}

module.exports = {
    confirmProductionProject,
    main,
    parseArgs,
    resolveMode,
    runProvisioning
};

if (require.main === module) {
    main();
}
