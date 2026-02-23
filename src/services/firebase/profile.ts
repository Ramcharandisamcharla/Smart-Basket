import {
  updateProfile,
  updatePassword,
  reauthenticateWithCredential,
  EmailAuthProvider,
} from 'firebase/auth';
import {
  doc,
  updateDoc,
  Timestamp,
  getDoc,
} from 'firebase/firestore';
import { FirebaseError } from 'firebase/app';
import { auth, db } from './config';

export interface UserProfile {
  displayName?: string;
  email: string;
  phone?: string;
  photoURL?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

// Update user profile information
export const updateUserProfile = async (
  userId: string,
  profileData: Partial<UserProfile>
): Promise<boolean> => {
  try {
    const currentUser = auth.currentUser;

    if (currentUser) {
      // ✅ FIX: replace `any` with proper typing
      const updateData: {
        displayName?: string;
        photoURL?: string;
      } = {};

      if (profileData.displayName) {
        updateData.displayName = profileData.displayName;
      }

      if (profileData.photoURL) {
        updateData.photoURL = profileData.photoURL;
      }

      if (Object.keys(updateData).length > 0) {
        await updateProfile(currentUser, updateData);
      }
    }

    const userDocRef = doc(db, 'users', userId);
    await updateDoc(userDocRef, {
      ...profileData,
      updatedAt: Timestamp.now(),
    });

    return true;
  } catch (error: unknown) {
    console.error('Error updating profile:', error);

    if (error instanceof FirebaseError) {
      throw error;
    }

    throw new Error('Failed to update user profile');
  }
};

// Change user password
export const changePassword = async (
  currentPassword: string,
  newPassword: string
): Promise<boolean> => {
  try {
    const currentUser = auth.currentUser;

    if (!currentUser || !currentUser.email) {
      throw new Error('No user logged in');
    }

    const credential = EmailAuthProvider.credential(
      currentUser.email,
      currentPassword
    );

    await reauthenticateWithCredential(currentUser, credential);
    await updatePassword(currentUser, newPassword);

    return true;
  } catch (error: unknown) {
    console.error('Error changing password:', error);

    if (error instanceof FirebaseError) {
      throw error;
    }

    throw new Error('Failed to change password');
  }
};

// Get full user profile
export const getUserProfile = async (
  userId: string
): Promise<UserProfile | null> => {
  try {
    const userDocRef = doc(db, 'users', userId);
    const userDoc = await getDoc(userDocRef);

    if (userDoc.exists()) {
      return userDoc.data() as UserProfile;
    }

    return null;
  } catch (error: unknown) {
    console.error('Error fetching user profile:', error);

    if (error instanceof FirebaseError) {
      throw error;
    }

    throw new Error('Failed to fetch user profile');
  }
};