
const REFERENCE_TOKEN = Symbol("fake-firestore-reference");
function clone(value) {
    return structuredClone(value);
}

function assertValidName(value, description) {
    if (
            typeof value !== "string" ||
            !value ||
            value !== value.trim()
            ) {
        throw new Error(
                `A valid ${description} is required.`
                );
    }
}

export function createFakeFirestore( {
beforeCommit,
        retryFirstAttempt = false
} = {}) {
    if (
            beforeCommit !== undefined &&
            typeof beforeCommit !== "function"
            ) {
        throw new Error(
                "beforeCommit must be a function."
                );
    }

    if (typeof retryFirstAttempt !== "boolean") {
        throw new Error(
                "retryFirstAttempt must be a boolean."
                );
    }

    const collections = new Map();

    let transactionAttempts = 0;
    let successfulCommits = 0;

    function getCollection(name) {
        assertValidName(name, "collection name");

        if (!collections.has(name)) {
            collections.set(name, new Map());
        }

        return collections.get(name);
    }

    function createDocumentReference(collectionName, id) {
        assertValidName(id, "document ID");

        return Object.freeze({
            [REFERENCE_TOKEN]: true,
            collectionName,
            id
        });
    }

    function assertValidReference(reference) {
        if (
                !reference ||
                reference[REFERENCE_TOKEN] !== true
                ) {
            throw new Error(
                    "Invalid or foreign Firestore document reference."
                    );
        }
    }

    function getDocument(reference) {
        assertValidReference(reference);

        return getCollection(reference.collectionName)
                .get(reference.id);
    }

    function createSnapshot(reference, value) {
        const exists = value !== undefined;

        return {
            exists,

            data() {
                return exists ? clone(value) : undefined;
            }
        };
    }

    function collection(name) {
        getCollection(name);

        return {
            doc(id) {
                return createDocumentReference(name, id);
            }
        };
    }

    async function runTransaction(updateFunction) {
        if (typeof updateFunction !== "function") {
            throw new Error(
                    "A transaction callback is required."
                    );
        }

        let attempt = 0;

        while (true) {
            attempt++;
            transactionAttempts++;

            const stagedWrites = new Map();

            let writeStarted = false;

            const transaction = {
                async get(reference) {
                    assertValidReference(reference);

                    if (writeStarted) {
                        throw new Error(
                                "Firestore transactions must perform all reads before writes."
                                );
                    }

                    const value = getDocument(reference);

                    return createSnapshot(reference, value);
                },

                set(reference, data) {
                    assertValidReference(reference);

                    if (
                            !data ||
                            typeof data !== "object" ||
                            Array.isArray(data)
                            ) {
                        throw new Error(
                                "Firestore document data must be an object."
                                );
                    }

                    writeStarted = true;

                    const key =
                            `${reference.collectionName}/${reference.id}`;

                    stagedWrites.set(key, {
                        reference,
                        data: clone(data)
                    });
                }
            };

            // Firestore may execute the callback again after a conflict.
            // This option simulates one discarded callback attempt.
            const result = await updateFunction(transaction);

            if (retryFirstAttempt && attempt === 1) {
                continue;
            }

            // No database changes occur until this hook succeeds.
            if (beforeCommit) {
                await beforeCommit({
                    attempt,
                    writes: Array.from(
                            stagedWrites.values(),
                            entry => ({
                                    collection: entry.reference.collectionName,
                                    id: entry.reference.id,
                                    data: clone(entry.data)
                                })
                    )
                });
            }

            // Apply all staged writes only after successful validation
            // and commit preparation.
            for (const entry of stagedWrites.values()) {
                getCollection(entry.reference.collectionName)
                        .set(
                                entry.reference.id,
                                clone(entry.data)
                                );
            }

            successfulCommits++;

            return result;
        }
    }

    // Test-only methods. These are not part of the production adapter.
    function seed(collectionName, id, data) {
        if (
                !data ||
                typeof data !== "object" ||
                Array.isArray(data)
                ) {
            throw new Error(
                    "Seed document data must be an object."
                    );
        }

        getCollection(collectionName).set(id, clone(data));
    }

    function readDocument(collectionName, id) {
        const value = getCollection(collectionName).get(id);

        return value === undefined ? null : clone(value);
    }

    function hasDocument(collectionName, id) {
        return getCollection(collectionName).has(id);
    }

    function getStats() {
        return {
            transactionAttempts,
            successfulCommits
        };
    }

    return {
        collection,
        runTransaction,

        // Test-only inspection and setup.
        seed,
        readDocument,
        hasDocument,
        getStats
    };
}
