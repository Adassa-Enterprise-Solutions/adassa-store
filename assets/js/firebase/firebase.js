/**
 * ADASSA STORE
 * Firebase Application Foundation
 *
 * Firebase JavaScript SDK: 13.5.1
 * Services: Authentication and Cloud Firestore
 */

import {
    initializeApp,
    getApp,
    getApps
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";

import {
    getAuth,
    connectAuthEmulator
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";

import {
    getFirestore,
    connectFirestoreEmulator
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

const firebaseConfig = {
    apiKey: "AIzaSyAd90bUYVz_wwHq2tX-0MZRPVi50qbEPhQ",
    authDomain: "adassa-store-dfdd1.firebaseapp.com",
    projectId: "adassa-store-dfdd1",
    storageBucket: "adassa-store-dfdd1.firebasestorage.app",
    messagingSenderId: "570660418280",
    appId: "1:570660418280:web:811f9def37ecf06ec84f5d"
};

export const app = getApps().length
    ? getApp()
    : initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);

const IS_LOCAL_DEVELOPMENT = [
    "localhost",
    "127.0.0.1"
].includes(window.location.hostname);

if (IS_LOCAL_DEVELOPMENT) {
    connectAuthEmulator(
        auth,
        "http://127.0.0.1:9099",
        { disableWarnings: true }
    );

    connectFirestoreEmulator(
        db,
        "127.0.0.1",
        8081
    );

    console.info("Firebase: Local emulators enabled.");
}
