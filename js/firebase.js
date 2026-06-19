// ============================================================
// ONE CHATTING — Firebase Module
// All Firebase SDK imports, config, and re-exports live here.
// Every other module imports firebase from this file only.
// ============================================================

import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js';
import {
  getAuth,
  signInAnonymously,
  onAuthStateChanged,
} from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js';
import {
  getFirestore,
  collection,
  doc,
  addDoc,
  setDoc,
  updateDoc,
  deleteField,
  arrayUnion,
  arrayRemove,
  getDocs,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js';

const firebaseConfig = {
  apiKey:            'AIzaSyBuTffPayws7c_TlXyDn4IwyQYk9U0f5yQ',
  authDomain:        'chatting-9b0bd.firebaseapp.com',
  databaseURL:       'https://chatting-9b0bd-default-rtdb.firebaseio.com',
  projectId:         'chatting-9b0bd',
  storageBucket:     'chatting-9b0bd.firebasestorage.app',
  messagingSenderId: '239219464419',
  appId:             '1:239219464419:web:7428d2011f386025a9cdd6',
  measurementId:     'G-PWYG0N3KP4',
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db   = getFirestore(app);

// Re-export everything so other modules only need one import
export {
  signInAnonymously,
  onAuthStateChanged,
  collection,
  doc,
  addDoc,
  setDoc,
  updateDoc,
  deleteField,
  arrayUnion,
  arrayRemove,
  getDocs,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  serverTimestamp,
};
