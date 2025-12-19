import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";

const firebaseConfig = {
    apiKey: "AIzaSyAAKbUj_lVQzRlS61EGIk9F_w3okwwaSHQ",
    authDomain: "divyadesam-8bfcc.firebaseapp.com",
    projectId: "divyadesam-8bfcc",
    storageBucket: "divyadesam-8bfcc.firebasestorage.app",
    messagingSenderId: "791118830146",
    appId: "1:791118830146:web:dce9be20105c5124deebdb"
};


const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);
