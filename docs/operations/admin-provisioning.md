# Administrator Provisioning Operations

## 1. Purpose

This procedure assigns or revokes the Firebase Authentication
`admin: true` custom claim for an explicitly identified Firebase UID.

Administrator provisioning is an out-of-band administrative operation.
It is not available through the public website or customer-facing
application.

The implementation consists of:

- `functions/scripts/admin-provisioning.js`
- `functions/scripts/provision-admin.js`
- `functions/scripts/admin-provisioning-emulator.integration.js`

## 2. Safeguards

The provisioning utility:

- Requires an explicit Firebase Authentication UID.
- Supports only `grant` and `revoke` actions.
- Preserves unrelated existing custom claims.
- Checks the Firebase custom claims payload size limit.
- Refuses implicit production execution.
- Requires `--confirm-production` for production execution.
- Requires the operator to type the exact Firebase project ID.
- Restricts emulator mode to a local Auth emulator.
- Requires explicit `--emulator` selection in emulator mode.

Production execution uses Firebase Application Default Credentials
(ADC). Service-account credentials must never be committed to the
repository, embedded in scripts, or exposed to website clients.

## 3. Emulator integration test

Start the Auth emulator from the project root:

    firebase emulators:start --only auth --project adassa-store-dfdd1

Keep the emulator running.

In another terminal:

    cd ~/projects/adassa-store/functions
    export FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099
    node scripts/admin-provisioning-emulator.integration.js

The integration test creates a temporary Auth emulator account,
assigns unrelated initial claims, invokes the CLI to grant and revoke
the administrator claim, verifies that unrelated claims are preserved,
and deletes the temporary account.

The integration test must not be run against production.

## 4. CLI usage

Run commands from the `functions` directory.

General syntax:

    node scripts/provision-admin.js <grant|revoke> \
      --uid "FIREBASE_AUTH_UID" \
      --project "FIREBASE_PROJECT_ID" \
      --operator "OPERATOR_DESCRIPTION" \
      --reason "OPERATIONAL_REASON" \
      [--emulator | --confirm-production]

Required options:

- `--uid`: Exact Firebase Authentication UID.
- `--project`: Firebase project ID.
- `--operator`: Operator identification supplied by the person running
  the command.
- `--reason`: Explanation for the operation.

Optional mode flags:

- `--emulator`: Explicitly selects local Auth emulator mode.
- `--confirm-production`: Enables the production confirmation procedure.

Do not combine the two mode flags.

## 5. Production procedure

Production provisioning requires:

1. Confirming the intended Firebase project ID.
2. Confirming the target user's UID independently.
3. Ensuring the operator is authorized to perform the change.
4. Ensuring Firebase ADC is configured for the intended project.
5. Reviewing the requested action and operational reason.
6. Running the command with `--confirm-production`.
7. Typing the exact Firebase project ID when prompted.
8. Verifying the resulting custom claims using a trusted administrative
   procedure.

Example command structure (replace every value with verified information):

    node scripts/provision-admin.js grant \
      --uid "FIREBASE_AUTH_UID" \
      --project "FIREBASE_PROJECT_ID" \
      --operator "AUTHORIZED_OPERATOR" \
      --reason "Approved administrator appointment" \
      --confirm-production

For revocation, replace `grant` with `revoke` and provide the reason
for removing the administrator privilege.

The production confirmation prompt must be completed successfully
before the Firebase Admin SDK operation proceeds.

No production provisioning should be performed without explicit
authorization.

## 6. Operational records and audit limitations

After a successful operation, the CLI writes a structured JSON record
to standard output. It includes the timestamp, mode, project ID,
operator description, reason, UID, action, and claim-change result.

The operator should retain this output in an appropriately protected
operational record system.

Important limitations:

- The `operator` value is self-reported; the CLI does not independently
  authenticate the operator's identity.
- The JSON record is written to standard output; the CLI does not
  independently store or protect it.
- The provisioning operation does not create a document in the
  application's Firestore `adminAuditLogs` collection.
- A retained output record is not an immutable audit trail.

Organizations requiring independently attributable and tamper-resistant
audit evidence must provide a separately controlled logging and
retention mechanism.

## 7. Security and maintenance

- Never expose the provisioning CLI through a callable Cloud Function
  or public website endpoint.
- Never grant administrator privileges based solely on an application
  submission or verified email address.
- Verify the UID and project before every production operation.
- Preserve operational records according to the organization's
  security and retention requirements.
- Review administrator privileges periodically.
