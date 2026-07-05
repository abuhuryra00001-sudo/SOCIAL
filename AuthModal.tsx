import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { User, Mail, Lock, Settings, Edit2, Check, RefreshCw, LogOut, ArrowRight, Camera, ShieldAlert } from "lucide-react";
import { auth, db } from "../firebase";
import { signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut } from "firebase/auth";
import { doc, getDoc, setDoc, updateDoc, collection, query, where, getDocs, addDoc } from "firebase/firestore";
import { UserProfile } from "../types";
import { resolveGoogleDriveUrl } from "../utils/e2ee";
import { playSound } from "../utils/sound";

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUserProfile: UserProfile | null;
  setCurrentUserProfile: (profile: UserProfile | null) => void;
}

export default function AuthModal({
  isOpen,
  onClose,
  currentUserProfile,
  setCurrentUserProfile,
}: AuthModalProps) {
  const [activeAuthTab, setActiveAuthTab] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [fullName, setFullName] = useState("");
  
  // Profile edit states
  const [editName, setEditName] = useState("");
  const [editUsername, setEditUsername] = useState("");
  const [editPhotoUrl, setEditPhotoUrl] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<React.ReactNode | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // States for block / unban request feature
  const [showUnbanRequestForm, setShowUnbanRequestForm] = useState(false);
  const [bannedUserEmail, setBannedUserEmail] = useState("");
  const [unbanMessage, setUnbanMessage] = useState("");
  const [unbanSuccess, setUnbanSuccess] = useState<string | null>(null);
  const [submittingUnban, setSubmittingUnban] = useState(false);

  const handleUnbanRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setUnbanSuccess(null);
    setSubmittingUnban(true);

    const cleanEmail = bannedUserEmail.trim().toLowerCase();
    const cleanMessage = unbanMessage.trim();

    if (!cleanEmail || !cleanMessage) {
      setError("Please specify both your registered email and your message / masla.");
      setSubmittingUnban(false);
      playSound("error");
      return;
    }

    try {
      await addDoc(collection(db, "unban_requests"), {
        email: cleanEmail,
        message: cleanMessage,
        createdAt: Date.now()
      });
      playSound("success");
      setUnbanSuccess("Your appeal has been submitted successfully to the Admin. Please wait 10 min or ask Admin to unlock your account!");
      setUnbanMessage("");
    } catch (err) {
      console.error("Error submitting unban request:", err);
      setError("Failed to submit appeal request. Please try again.");
      playSound("error");
    } finally {
      setSubmittingUnban(false);
    }
  };

  // Sync profile details if logged in
  useEffect(() => {
    if (currentUserProfile) {
      setEditName(currentUserProfile.name);
      setEditUsername(currentUserProfile.username);
      setEditPhotoUrl(currentUserProfile.photoUrl);
    }
  }, [currentUserProfile]);

  if (!isOpen) return null;

  // Login handler: Only Email and Password required
  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setLoading(true);

    const cleanEmail = email.trim().toLowerCase();
    const cleanPassword = password.trim();

    if (!cleanEmail || !cleanPassword) {
      setError("Please fill in both email and password.");
      setLoading(false);
      playSound("error");
      return;
    }

    try {
      const userCredential = await signInWithEmailAndPassword(auth, cleanEmail, cleanPassword);
      const uid = userCredential.user.uid;
      
      const userDocRef = doc(db, "users", uid);
      const userDocSnap = await getDoc(userDocRef);
      
      if (userDocSnap.exists()) {
        const profileData = userDocSnap.data() as UserProfile;

        // CHECK BAN STATUS (Using stored banDuration, default to 1 day)
        if (profileData.isBanned) {
          const bannedAt = profileData.bannedAt || 0;
          const elapsed = Date.now() - bannedAt;
          // Use user.banDuration if present, otherwise default to 1 day (24 * 60 * 60 * 1000)
          const banDuration = profileData.banDuration !== undefined ? profileData.banDuration : (24 * 60 * 60 * 1000);

          if (elapsed < banDuration) {
            // Still banned
            const secondsLeft = Math.ceil((banDuration - elapsed) / 1000);
            const daysLeft = Math.floor(secondsLeft / (24 * 3600));
            const hoursLeft = Math.floor((secondsLeft % (24 * 3600)) / 3600);
            const minsLeft = Math.floor((secondsLeft % 3600) / 60);
            const secsLeft = secondsLeft % 60;

            let remainingLabel = "";
            if (daysLeft > 0) remainingLabel += `${daysLeft}d `;
            if (hoursLeft > 0 || daysLeft > 0) remainingLabel += `${hoursLeft}h `;
            remainingLabel += `${minsLeft}m ${secsLeft}s`;

            await signOut(auth);
            setCurrentUserProfile(null);
            setBannedUserEmail(cleanEmail);
            setShowUnbanRequestForm(true);
            setError(
              <div className="space-y-1.5 text-left">
                <p className="font-extrabold text-rose-600 dark:text-rose-400 font-sans">YOU ARE BLOCKED BY ADMIN!</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed font-sans">
                  Apka account admin ne block kar diya hai.
                </p>
                <p className="text-xs font-mono text-rose-500">
                  Try again after: <span className="font-bold">{remainingLabel}</span>
                </p>
              </div>
            );
            setLoading(false);
            playSound("error");
            return;
          } else {
            // Ban duration elapsed, unlock user automatically
            await updateDoc(userDocRef, {
              isBanned: false,
              bannedAt: null,
              banDuration: null
            });
            profileData.isBanned = false;
            profileData.bannedAt = undefined;
            profileData.banDuration = undefined;
          }
        }

        await updateDoc(userDocRef, {
          online: true,
          lastSeen: Date.now(),
        });
        setCurrentUserProfile({ ...profileData, online: true });
        setSuccess("Welcome back, logged in successfully!");
        playSound("success");
        setTimeout(() => {
          onClose();
          setSuccess(null);
        }, 1500);
      } else {
        const fallbackProfile: UserProfile = {
          uid,
          email: cleanEmail,
          username: cleanEmail.split("@")[0],
          name: "User",
          photoUrl: "",
          online: true,
          lastSeen: Date.now(),
          createdAt: Date.now(),
        };
        await setDoc(userDocRef, fallbackProfile);
        setCurrentUserProfile(fallbackProfile);
        setSuccess("Profile initialized. Logged in!");
        playSound("success");
        setTimeout(() => {
          onClose();
          setSuccess(null);
        }, 1500);
      }
    } catch (err: any) {
      console.error("Login error:", err);
      let errMsg: React.ReactNode = "Incorrect email or password. Please try again.";
      if (err.code === "auth/user-not-found" || err.code === "auth/wrong-password" || err.code === "auth/invalid-credential") {
        errMsg = "Incorrect email or password.";
      } else if (err.code === "auth/invalid-email") {
        errMsg = "Invalid email format.";
      } else if (err.code === "auth/operation-not-allowed") {
        const projectId = auth.app.options.projectId || "gen-lang-client-0087290511";
        const consoleUrl = `https://console.firebase.google.com/project/${projectId}/authentication/providers`;
        errMsg = (
          <div className="space-y-1 text-left">
            <p className="font-bold text-rose-600 dark:text-rose-400">Email/Password login is not allowed / disabled hai!</p>
            <p className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
              Pehle aapko Firebase Console mein Email & Password sign-in method enable karna hoga:
            </p>
            <a 
              href={consoleUrl} 
              target="_blank" 
              rel="noopener noreferrer" 
              className="text-blue-500 dark:text-blue-400 underline font-semibold block text-[11px] hover:text-blue-600 transition-colors"
            >
              Open Firebase Console (Click Here) ↗
            </a>
          </div>
        );
      }
      setError(errMsg);
      playSound("error");
    } finally {
      setLoading(false);
    }
  };

  // Signup handler: Username, Email and Password required
  const handleSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setLoading(true);

    const cleanEmail = email.trim().toLowerCase();
    const cleanPassword = password.trim();
    const cleanUsername = username.trim().toLowerCase();
    const cleanFullName = fullName.trim() || cleanUsername;

    if (!cleanEmail || !cleanPassword || !cleanUsername) {
      setError("Please fill in username, email, and password.");
      setLoading(false);
      playSound("error");
      return;
    }

    const usernameRegex = /^[a-zA-Z0-9_]{3,15}$/;
    if (!usernameRegex.test(cleanUsername)) {
      setError("Username must be 3-15 alphanumeric characters (a-z, 0-9, _).");
      setLoading(false);
      playSound("error");
      return;
    }

    try {
      // Check if username is taken in Firestore
      const usersRef = collection(db, "users");
      const usernameQuery = query(usersRef, where("username", "==", cleanUsername));
      const usernameSnap = await getDocs(usernameQuery);
      
      if (!usernameSnap.empty) {
        setError("This username is already taken by another member.");
        setLoading(false);
        playSound("error");
        return;
      }

      // Create Firebase Auth user
      const userCredential = await createUserWithEmailAndPassword(auth, cleanEmail, cleanPassword);
      const uid = userCredential.user.uid;

      // Save user profile to Firestore
      const newProfile: UserProfile = {
        uid,
        email: cleanEmail,
        username: cleanUsername,
        name: cleanFullName,
        photoUrl: "",
        online: true,
        lastSeen: Date.now(),
        createdAt: Date.now(),
      };

      await setDoc(doc(db, "users", uid), newProfile);
      setCurrentUserProfile(newProfile);
      setSuccess("Account created and logged in successfully!");
      playSound("success");
      setTimeout(() => {
        onClose();
        setSuccess(null);
      }, 1500);
    } catch (err: any) {
      console.error("Signup error:", err);
      let errMsg: React.ReactNode = err.message || "Failed to create account.";
      if (err.code === "auth/email-already-in-use") {
        errMsg = "This email is already registered.";
      } else if (err.code === "auth/weak-password") {
        errMsg = "Password should be at least 6 characters.";
      } else if (err.code === "auth/invalid-email") {
        errMsg = "Invalid email format.";
      } else if (err.code === "auth/operation-not-allowed") {
        const projectId = auth.app.options.projectId || "gen-lang-client-0087290511";
        const consoleUrl = `https://console.firebase.google.com/project/${projectId}/authentication/providers`;
        errMsg = (
          <div className="space-y-1 text-left">
            <p className="font-bold text-rose-600 dark:text-rose-400">Email/Password signup is not allowed / disabled hai!</p>
            <p className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
              Pehle aapko Firebase Console mein Email & Password sign-in method enable karna hoga:
            </p>
            <a 
              href={consoleUrl} 
              target="_blank" 
              rel="noopener noreferrer" 
              className="text-blue-500 dark:text-blue-400 underline font-semibold block text-[11px] hover:text-blue-600 transition-colors"
            >
              Open Firebase Console (Click Here) ↗
            </a>
          </div>
        );
      }
      setError(errMsg);
      playSound("error");
    } finally {
      setLoading(false);
    }
  };

  const handleSkipAuth = () => {
    playSound("click");
    sessionStorage.setItem("farhan_auth_skipped", "true");
    onClose();
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUserProfile) return;
    setError(null);
    setSuccess(null);
    setLoading(true);

    const cleanName = editName.trim();
    const cleanUsername = editUsername.trim().toLowerCase();
    const resolvedPhotoUrl = resolveGoogleDriveUrl(editPhotoUrl.trim());

    if (!cleanName || !cleanUsername) {
      setError("Name and username cannot be blank.");
      setLoading(false);
      playSound("error");
      return;
    }

    try {
      // Check if username was updated and if it's unique
      if (cleanUsername !== currentUserProfile.username) {
        const usernameRegex = /^[a-zA-Z0-9_]{3,15}$/;
        if (!usernameRegex.test(cleanUsername)) {
          setError("Username must be 3-15 alphanumeric characters or underscore.");
          setLoading(false);
          playSound("error");
          return;
        }

        const usersRef = collection(db, "users");
        const usernameQuery = query(usersRef, where("username", "==", cleanUsername));
        const usernameSnap = await getDocs(usernameQuery);
        if (!usernameSnap.empty) {
          setError("This username is already taken.");
          setLoading(false);
          playSound("error");
          return;
        }
      }

      // Update Firestore
      const userRef = doc(db, "users", currentUserProfile.uid);
      const updatedData = {
        name: cleanName,
        username: cleanUsername,
        photoUrl: resolvedPhotoUrl,
      };

      await updateDoc(userRef, updatedData);

      const updatedProfile = {
        ...currentUserProfile,
        ...updatedData,
      };

      setCurrentUserProfile(updatedProfile);
      setSuccess("Profile settings updated successfully!");
      playSound("success");
      setTimeout(() => setSuccess(null), 2000);
    } catch (err: any) {
      console.error("Profile update error:", err);
      setError("Failed to save profile changes.");
      playSound("error");
    } finally {
      setLoading(false);
    }
  };

  const handleUserLogout = async () => {
    if (!currentUserProfile) return;
    try {
      // Set offline status
      const userRef = doc(db, "users", currentUserProfile.uid);
      await updateDoc(userRef, { online: false });
      
      await signOut(auth);
      setCurrentUserProfile(null);
      playSound("click");
      onClose();
    } catch (err) {
      console.error("Sign out error:", err);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="absolute inset-0 bg-slate-950/60 backdrop-blur-md"
      />

      {/* Modal Card */}
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className={`relative overflow-hidden bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 transition-all duration-300 z-10 shadow-2xl ${
          currentUserProfile 
            ? "fixed inset-0 w-full h-full p-6 sm:p-12 overflow-y-auto flex flex-col justify-center items-center rounded-none border-none max-w-none bg-slate-50 dark:bg-slate-950" 
            : "w-full max-w-md rounded-3xl p-6 sm:p-8"
        }`}
      >
        {/* Top bar styling */}
        <div className="absolute top-0 inset-x-0 h-1.5 bg-gradient-to-r from-blue-500 via-indigo-500 to-purple-500" />

        {/* Close and settings controls */}
        <div className="flex items-center justify-end mb-4">
          <button
            onClick={() => {
              playSound("click");
              onClose();
            }}
            className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-all cursor-pointer text-lg font-black block leading-none w-7 h-7 flex items-center justify-center"
          >
            ×
          </button>
        </div>

        {/* Dynamic Inner Layout */}
        <AnimatePresence mode="wait">
          {showUnbanRequestForm ? (
            /* =================== UNBAN APPEAL / SUPPORT FORM =================== */
            <motion.div
              key="unban-request-appeal"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="space-y-5"
            >
              <div className="text-center space-y-1.5">
                <div className="w-12 h-12 rounded-full bg-rose-500/10 text-rose-500 flex items-center justify-center mx-auto mb-1">
                  <ShieldAlert className="w-6 h-6 animate-pulse" />
                </div>
                <h3 className="font-display font-black text-xl tracking-tight text-slate-900 dark:text-slate-100">
                  Request Admin / Appeal Block
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Apna masla niche likhiye. Admin aapki request review kar ke 10 min mein unlock karega.
                </p>
              </div>

              {error && (
                <div className="p-3 bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 text-xs font-semibold rounded-xl flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <div className="flex-1">{error}</div>
                </div>
              )}

              {unbanSuccess ? (
                <div className="p-4 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 text-xs font-semibold rounded-2xl flex flex-col items-center gap-2 text-center">
                  <Check className="w-6 h-6 text-emerald-500" />
                  <span>{unbanSuccess}</span>
                  <button
                    onClick={() => {
                      playSound("click");
                      setShowUnbanRequestForm(false);
                      setError(null);
                    }}
                    className="mt-2 text-[10px] font-bold text-indigo-500 hover:underline uppercase tracking-wide cursor-pointer bg-transparent border-none"
                  >
                    Back to Login
                  </button>
                </div>
              ) : (
                <form onSubmit={handleUnbanRequestSubmit} className="space-y-4">
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                      Registered Email Address
                    </label>
                    <input
                      type="email"
                      required
                      placeholder="e.g. rehanalialiali06@gmail.com"
                      value={bannedUserEmail}
                      onChange={(e) => setBannedUserEmail(e.target.value)}
                      className="w-full px-3.5 py-2 border rounded-xl text-sm bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                      Your Appeal Message / Apna Masla
                    </label>
                    <textarea
                      required
                      rows={4}
                      placeholder="Likhiye kyun aapka account unblock kiya jaye..."
                      value={unbanMessage}
                      onChange={(e) => setUnbanMessage(e.target.value)}
                      className="w-full px-3.5 py-2.5 border rounded-xl text-xs bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none resize-none leading-relaxed"
                    />
                  </div>

                  <div className="flex gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        playSound("click");
                        setShowUnbanRequestForm(false);
                        setError(null);
                      }}
                      className="flex-1 py-2.5 border border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 rounded-xl text-xs font-bold uppercase tracking-wider transition-all hover:bg-slate-50 dark:hover:bg-slate-950 cursor-pointer bg-transparent"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={submittingUnban}
                      className="flex-1 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold uppercase tracking-wider transition-all cursor-pointer disabled:opacity-50 border-none flex items-center justify-center gap-1.5"
                    >
                      {submittingUnban ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <ArrowRight className="w-3.5 h-3.5" />}
                      <span>Send Request</span>
                    </button>
                  </div>
                </form>
              )}
            </motion.div>
          ) : !currentUserProfile ? (
            /* =================== AUTH FORM (SIGNIN/SIGNUP) =================== */
            <motion.div
              key="auth-signup-login"
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 10 }}
              className="space-y-4"
            >
              <div className="text-center space-y-1.5">
                <h3 className="font-display font-black text-2xl tracking-tight text-slate-900 dark:text-slate-100">
                  Join Social xx Portal
                </h3>
                <p className="text-xs text-slate-400 dark:text-slate-500 px-4">
                  {activeAuthTab === "login" 
                    ? "Log in with your email and password to unlock interactions."
                    : "Create an account with a unique username, email, and password."}
                </p>
              </div>

              {/* Distinct Tabs for Login and Sign Up */}
              <div className="flex border-b border-slate-150/60 dark:border-slate-800/80 mb-2 p-1 bg-slate-50 dark:bg-slate-950 rounded-2xl">
                <button
                  type="button"
                  onClick={() => { playSound("click"); setActiveAuthTab("login"); setError(null); }}
                  className={`flex-1 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer border-none ${
                    activeAuthTab === "login"
                      ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm font-extrabold"
                      : "text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
                  }`}
                >
                  Sign In (Login)
                </button>
                <button
                  type="button"
                  onClick={() => { playSound("click"); setActiveAuthTab("signup"); setError(null); }}
                  className={`flex-1 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer border-none ${
                    activeAuthTab === "signup"
                      ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm font-extrabold"
                      : "text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
                  }`}
                >
                  Create Account (Signup)
                </button>
              </div>

              {error && (
                <div className="p-3.5 bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 text-xs font-semibold rounded-xl flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <div className="flex-1">{error}</div>
                </div>
              )}

              {success && (
                <div className="p-3 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 text-xs font-semibold rounded-xl flex items-center gap-2">
                  <Check className="w-4 h-4" />
                  <span>{success}</span>
                </div>
              )}

              <form onSubmit={activeAuthTab === "login" ? handleLoginSubmit : handleSignupSubmit} className="space-y-3.5">
                {/* Username Input - ONLY shown on Signup */}
                {activeAuthTab === "signup" && (
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-indigo-500 mb-1">
                      Pick a Unique Username
                    </label>
                    <div className="relative">
                      <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-indigo-400" />
                      <input
                        type="text"
                        required
                        placeholder="e.g. alex_99"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        className="w-full pl-9 pr-3 py-2 border rounded-xl text-sm bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:ring-2 focus:ring-indigo-500/40 focus:outline-none font-mono"
                      />
                    </div>
                  </div>
                )}

                {/* Email Input */}
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-1">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input
                      type="email"
                      required
                      placeholder="e.g. alex@gmail.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 border rounded-xl text-sm bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:ring-2 focus:ring-indigo-500/40 focus:outline-none"
                    />
                  </div>
                </div>

                {/* Password Input */}
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-1">
                    Secret Password
                  </label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input
                      type="password"
                      required
                      placeholder="Min 6 characters"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 border rounded-xl text-sm bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:ring-2 focus:ring-indigo-500/40 focus:outline-none"
                    />
                  </div>
                </div>

                {/* Full Name / Display Name Input - ONLY shown on Signup */}
                {activeAuthTab === "signup" && (
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-1">
                      Full Name / Display Name (Optional)
                    </label>
                    <input
                      type="text"
                      placeholder="Your name for other users to see"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full px-3.5 py-2 border rounded-xl text-sm bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:ring-2 focus:ring-indigo-500/40 focus:outline-none"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 mt-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-sm font-bold tracking-wider uppercase transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 border-none"
                >
                  {loading ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <>
                      <span>{activeAuthTab === "login" ? "Sign In" : "Register Account"}</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>

                {/* Skip option */}
                <div className="pt-2 text-center">
                  <button
                    type="button"
                    onClick={handleSkipAuth}
                    className="text-xs font-bold text-slate-400 hover:text-indigo-600 dark:text-slate-500 dark:hover:text-indigo-400 underline transition-all bg-transparent border-none cursor-pointer"
                  >
                    Skip & Browse as Guest
                  </button>
                </div>
              </form>
            </motion.div>
          ) : (
            /* =================== PROFILE EDIT MODULE =================== */
            <motion.div
              key="auth-logged-profile"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              className="w-full max-w-md mx-auto bg-white dark:bg-slate-900 border border-slate-250 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-xl space-y-5"
            >
              <div className="text-center">
                {/* Large Profile Image Box with Live Preview */}
                <div className="relative mx-auto w-24 h-24 rounded-full p-1 border-2 border-indigo-500 bg-slate-50 dark:bg-slate-950 shadow-xl overflow-hidden mb-3">
                  <img
                    src={editPhotoUrl ? editPhotoUrl : "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=250&q=80"}
                    alt={currentUserProfile.name}
                    className="w-full h-full object-cover rounded-full"
                    onError={(e) => {
                      (e.target as HTMLImageElement).src = "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=250&q=80";
                    }}
                  />
                  <div className="absolute inset-0 bg-black/45 flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity">
                    <Camera className="w-5 h-5 text-white" />
                  </div>
                </div>

                <h3 className="font-display font-black text-xl tracking-tight text-slate-900 dark:text-slate-100">
                  {currentUserProfile.name}
                </h3>
                <p className="text-xs font-mono text-indigo-500 font-bold">
                  @{currentUserProfile.username}
                </p>
              </div>

              {error && (
                <div className="p-3 bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 text-xs font-semibold rounded-xl flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <div className="flex-1">{error}</div>
                </div>
              )}

              {success && (
                <div className="p-3 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 text-xs font-semibold rounded-xl flex items-center gap-2">
                  <Check className="w-4 h-4" />
                  <span>{success}</span>
                </div>
              )}

              <form onSubmit={handleUpdateProfile} className="space-y-3.5">
                {/* Edit Display Name */}
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-1">
                    Display Name
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Enter name"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full px-3 py-2 border rounded-xl text-sm bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-indigo-500/40 focus:outline-none"
                  />
                </div>

                {/* Edit Username */}
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-1">
                    Username
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-mono font-bold text-slate-400">@</span>
                    <input
                      type="text"
                      required
                      placeholder="username"
                      value={editUsername}
                      onChange={(e) => setEditUsername(e.target.value)}
                      className="w-full pl-7 pr-3 py-2 border rounded-xl text-sm bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-indigo-500/40 focus:outline-none font-mono"
                    />
                  </div>
                </div>

                {/* Google Drive Photo URL */}
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-indigo-500 mb-1 flex items-center gap-1">
                    Google Drive Profile Photo URL
                  </label>
                  <input
                    type="text"
                    placeholder="Paste sharing view/download link..."
                    value={editPhotoUrl}
                    onChange={(e) => setEditPhotoUrl(e.target.value)}
                    className="w-full px-3 py-2 border rounded-xl text-sm bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-indigo-500/40 focus:outline-none text-xs"
                  />
                  <span className="block text-[9px] text-slate-400 mt-1">
                    Paste any view link from Google Drive. We automatically convert it to a direct live-rendering image!
                  </span>
                </div>

                <div className="flex gap-3 pt-2">
                  <button
                    type="submit"
                    disabled={loading}
                    className="flex-1 py-2 px-4 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold tracking-wider uppercase transition-all shadow-md flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {loading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                    <span>Save Changes</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleUserLogout}
                    className="py-2 px-4 bg-rose-50 dark:bg-rose-950/20 border border-rose-100 dark:border-rose-900/40 text-rose-600 dark:text-rose-400 rounded-xl text-xs font-bold tracking-wider uppercase hover:bg-rose-100 dark:hover:bg-rose-950/40 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Log Out</span>
                  </button>
                </div>
              </form>
            </motion.div>
          )}
        </AnimatePresence>

      </motion.div>
    </div>
  );
}
