
import { FirebaseOptions, initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

const parseFirebaseConfig = (): FirebaseOptions => {
	const rawConfig = import.meta.env.VITE_FIREBASE_CONFIG;

	if (!rawConfig || !rawConfig.trim()) {
		throw new Error('Missing VITE_FIREBASE_CONFIG. Add it to your .env file and restart the dev server.');
	}

	try {
		return JSON.parse(rawConfig) as FirebaseOptions;
	} catch {
		throw new Error('Invalid VITE_FIREBASE_CONFIG. It must be valid JSON in your .env file.');
	}
};

const firebaseConfig = parseFirebaseConfig();

// Initialize Firebase
const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
