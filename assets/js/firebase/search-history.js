
/**
 * ADASSA STORE
 * Firebase Search History
 *
 * Stores successful product search queries for verified users.
 * Search history is private to each Firebase UID.
 */

import { db } from "./firebase.js";

import {
        addDoc,
        collection,
        documentId,
        getDocs,
        limit,
        orderBy,
        query,
        serverTimestamp,
        writeBatch
        } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

const MAX_SEARCH_HISTORY = 20;

/**
 * Return a reference to the user's search-history collection.
 */
function getHistoryCollection(user) {
    if (!user || !user.uid || !user.emailVerified) {
        throw new Error("A verified Firebase user is required.");
    }

    return collection(
            db,
            "users",
            user.uid,
            "searchHistory"
            );
}

/**
 * Retrieve the most recent saved search.
 */
export async function getLatestSearch(user) {
    const history = getHistoryCollection(user);

    const historyQuery = query(
            history,
            orderBy("createdAt", "desc"),
        orderBy(documentId(), "desc"),
            limit(1)
            );

    const snapshot = await getDocs(historyQuery);

    if (snapshot.empty) {
        return null;
    }

    return snapshot.docs[0].data().query || null;
}

/**
 * Remove entries beyond the retention limit.
 */
async function trimSearchHistory(history) {
    const historyQuery = query(
            history,
            orderBy("createdAt", "desc"),
        orderBy(documentId(), "desc"),
            limit(MAX_SEARCH_HISTORY + 1)
            );

    const snapshot = await getDocs(historyQuery);

    if (snapshot.size <= MAX_SEARCH_HISTORY) {
        return;
    }

    const batch = writeBatch(db);

    snapshot.docs
            .slice(MAX_SEARCH_HISTORY)
            .forEach(document => {
                batch.delete(document.ref);
            });

    await batch.commit();
}

/**
 * Save a successful search.
 *
 * Consecutive identical searches are not duplicated.
 */
export async function saveSearch(user, searchText) {
    const history = getHistoryCollection(user);

    const search = searchText.trim();

    if (!search || search.length > 100) {
        return false;
    }

    const latestQuery = query(
            history,
            orderBy("createdAt", "desc"),
        orderBy(documentId(), "desc"),
            limit(1)
            );

    const latestSnapshot = await getDocs(latestQuery);

    if (!latestSnapshot.empty) {
        const previousSearch =
                latestSnapshot.docs[0].data().query || "";

        if (
                previousSearch.toLowerCase() === search.toLowerCase()
                ) {
            return false;
        }
    }

    await addDoc(history, {
        query: search,
        createdAt: serverTimestamp()
    });

    await trimSearchHistory(history);

    return true;
}
