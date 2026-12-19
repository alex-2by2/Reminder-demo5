import { getApp, getApps, initializeApp } from "firebase/app";
import {
  browserLocalPersistence,
  getAuth,
  setPersistence,
} from "firebase/auth";
import { getFirestore } from "firebase/firestore";

// Keep this project configuration aligned with the existing production PWA.
// Firebase web configuration is public client metadata; security is enforced
// by Authentication and Firestore rules, never by hiding this object.
const firebaseConfig = {
  apiKey: "AIzaSyDc-k1JnOySVExS4QbDsbkh7Ro9pvNydIY",
  authDomain: "reminder-76588.firebaseapp.com",
  projectId: "reminder-76588",
  storageBucket: "reminder-76588.firebasestorage.app",
  messagingSenderId: "813515230126",
  appId: "1:813515230126:web:dde11175645257dc44d63f",
  measurementId: "G-XXXXXXXXXX",
};

export const firebaseApp = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const firebaseAuth = getAuth(firebaseApp);
export const firestore = getFirestore(firebaseApp);

// Persist the same Firebase identity across browser restarts. Do not clear
// application storage on sign-out: reminders and offline data must survive.
export const authPersistenceReady = setPersistence(firebaseAuth, browserLocalPersistence);
