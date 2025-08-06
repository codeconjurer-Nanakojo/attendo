import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, createUserWithEmailAndPassword, signInWithEmailAndPassword } from 'firebase/auth';
import { getFirestore, collection, addDoc, serverTimestamp, query, where, getDocs, orderBy, doc, onSnapshot, getDoc, setDoc, updateDoc } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: "AIzaSyBHn6fO68WmEGixrHCfWD4Gfw405HPaSac",
  authDomain: "attendo-c72e9.firebaseapp.com",
  projectId: "attendo-c72e9",
  storageBucket: "attendo-c72e9.firebasestorage.app",
  messagingSenderId: "723274549869",
  appId: "1:723274549869:web:23eb4c9dc82b547678cd64",
  measurementId: "G-8NKS4G4S76"
};

const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();

const auth = getAuth(app);
const db = getFirestore(app);

export { app, auth, db, GoogleAuthProvider, signInWithPopup, signOut, collection, addDoc, serverTimestamp, query, where, getDocs, orderBy, doc, onSnapshot, getDoc, setDoc, updateDoc, createUserWithEmailAndPassword, signInWithEmailAndPassword };
