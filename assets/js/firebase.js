/**
 * Firebase client initialization for Adassa Store.
 *
 * This module is loaded only by pages that import it. Keep Firebase service
 * imports (Auth, Firestore, etc.) in the modules that actually use them.
 *
 * Firebase web configuration is public client configuration. Never place
 * AliExpress secrets, service-account credentials, or private API keys here.
 */

import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";

const firebaseConfig = {
  apiKey: "AIzaSyAd90bUYVz_wwHq2tX-0MZRPVi50qbEPhQ",
  authDomain: "adassa-store-dfdd1.firebaseapp.com",
  projectId: "adassa-store-dfdd1",
  storageBucket: "adassa-store-dfdd1.firebasestorage.app",
  messagingSenderId: "570660418280",
  appId: "1:570660418280:web:811f9def37ecf06ec84f5d"
};

export const firebaseApp = initializeApp(firebaseConfig);
