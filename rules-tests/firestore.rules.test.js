import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import {
    after,
    before,
    beforeEach,
    test
} from "node:test";
import assert from "node:assert/strict";

import {
    initializeTestEnvironment,
    assertSucceeds,
    assertFails
} from "@firebase/rules-unit-testing";

import {
    collection,
    deleteDoc,
    doc,
    getDoc,
    getDocs,
    serverTimestamp,
    setDoc,
    updateDoc
} from "firebase/firestore";

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectId = "adassa-store-dfdd1";
const rules = readFileSync(
    resolve(__dirname, "../firestore.rules"),
    "utf8"
);

let testEnv;

before(async () => {
    testEnv = await initializeTestEnvironment({
        projectId,
        firestore: {
            host: "127.0.0.1",
            port: 8081,
            rules
        }
    });
});

beforeEach(async () => {
    await testEnv.clearFirestore();
});

after(async () => {
    await testEnv.cleanup();
});

test("Search History security rules enforce owner and data restrictions", async () => {
    const owner = testEnv.authenticatedContext("owner", {
        email_verified: true
    }).firestore();

    const unverifiedUser = testEnv.authenticatedContext("unverified", {
        email_verified: false
    }).firestore();

    const otherUser = testEnv.authenticatedContext("other-user", {
        email_verified: true
    }).firestore();

    const anonymous = testEnv.unauthenticatedContext().firestore();

    const ownerRecord = doc(
        owner,
        "users/owner/searchHistory/search-1"
    );

    // Verified owner can create a valid search.
    await assertSucceeds(setDoc(ownerRecord, {
        query: "keyboard",
        createdAt: serverTimestamp()
    }));

    // Verified owner can read and list their own history.
    await assertSucceeds(getDoc(ownerRecord));
    await assertSucceeds(
        getDocs(collection(owner, "users/owner/searchHistory"))
    );

    // Other users cannot read or list the owner's history.
    await assertFails(getDoc(doc(
        otherUser,
        "users/owner/searchHistory/search-1"
    )));
    await assertFails(getDocs(collection(
        otherUser,
        "users/owner/searchHistory"
    )));

    // Unverified and anonymous users cannot create records.
    await assertFails(setDoc(doc(
        unverifiedUser,
        "users/unverified/searchHistory/search-1"
    ), {
        query: "mouse",
        createdAt: serverTimestamp()
    }));

    await assertFails(setDoc(doc(
        anonymous,
        "users/anonymous/searchHistory/search-1"
    ), {
        query: "mouse",
        createdAt: serverTimestamp()
    }));

    // A verified user cannot write into another user's path.
    await assertFails(setDoc(doc(
        otherUser,
        "users/owner/searchHistory/intrusion"
    ), {
        query: "unauthorized",
        createdAt: serverTimestamp()
    }));

    // Updates are prohibited, even for the owner.
    await assertFails(updateDoc(ownerRecord, {
        query: "updated"
    }));

    // Invalid records are rejected.
    await assertFails(setDoc(doc(
        owner,
        "users/owner/searchHistory/empty-query"
    ), {
        query: "",
        createdAt: serverTimestamp()
    }));

    await assertFails(setDoc(doc(
        owner,
        "users/owner/searchHistory/long-query"
    ), {
        query: "x".repeat(101),
        createdAt: serverTimestamp()
    }));

    await assertFails(setDoc(doc(
        owner,
        "users/owner/searchHistory/extra-field"
    ), {
        query: "mouse",
        createdAt: serverTimestamp(),
        extra: "not allowed"
    }));

    await assertFails(setDoc(doc(
        owner,
        "users/owner/searchHistory/client-timestamp"
    ), {
        query: "mouse",
        createdAt: new Date()
    }));

    // Owner can delete their own record.
    await assertSucceeds(deleteDoc(ownerRecord));

    // Default-deny rule prevents access outside Search History.
    await assertFails(getDoc(doc(owner, "private/example")));
});
