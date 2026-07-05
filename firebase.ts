import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getAuth } from "firebase/auth";

// Your web app's Firebase configuration from firebase-applet-config.json
const firebaseConfig = {
  apiKey: "AIzaSyAMsfSpUNdUnZMijI8Isf8zbrVjDy_vrO4",
  authDomain: "social-34efb.firebaseapp.com",
  databaseURL: "https://social-34efb-default-rtdb.firebaseio.com",
  projectId: "social-34efb",
  storageBucket: "social-34efb.firebasestorage.app",
  messagingSenderId: "9927574940",
  appId: "1:9927574940:web:0117503dbadadc18cef459",
  measurementId: "G-EJXKSX99TT"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Initialize Firestore (default database for your custom Firebase project)
export const db = getFirestore(app);
export const auth = getAuth(app);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  }
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid || null,
      email: auth.currentUser?.email || null,
      emailVerified: auth.currentUser?.emailVerified || null,
      isAnonymous: auth.currentUser?.isAnonymous || null,
      tenantId: auth.currentUser?.tenantId || null,
      providerInfo: auth.currentUser?.providerData?.map(provider => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

