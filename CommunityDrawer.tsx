import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { X, MessageSquare, Sparkles, Users, User, ArrowLeft } from "lucide-react";
import { UserProfile } from "../types";
import { playSound } from "../utils/sound";
import Guestbook from "./Guestbook";
import ChatSystem from "./ChatSystem";
import { db, handleFirestoreError, OperationType } from "../firebase";
import { collection, onSnapshot } from "firebase/firestore";

interface CommunityDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  activeTab: "guestbook" | "chat" | "online";
  setActiveTab: (tab: "guestbook" | "chat" | "online") => void;
  currentUserProfile: UserProfile | null;
  onRequireAuth: () => void;
  isAdmin: boolean;
  onCheckBlockedFeature?: (featureId: string, label: string) => boolean;
  adminName?: string;
  adminSettings?: any;
}

export default function CommunityDrawer({
  isOpen,
  onClose,
  activeTab,
  setActiveTab,
  currentUserProfile,
  onRequireAuth,
  isAdmin,
  onCheckBlockedFeature,
  adminName = "huryra",
  adminSettings,
}: CommunityDrawerProps) {
  const [onlineUsers, setOnlineUsers] = useState<UserProfile[]>([]);

  // Listen to online users specifically for the Online Fans list
  useEffect(() => {
    if (!isOpen) return;
    const unsubscribe = onSnapshot(
      collection(db, "users"),
      (snapshot) => {
        const list: UserProfile[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          // Include online users who are not the current user
          if (data.online && docSnap.id !== currentUserProfile?.uid && docSnap.id !== "admin") {
            list.push({
              uid: docSnap.id,
              email: data.email || "",
              username: data.username || "",
              name: data.name || "",
              photoUrl: data.photoUrl || "",
              online: true,
              lastSeen: data.lastSeen || 0,
              createdAt: data.createdAt || 0,
            });
          }
        });
        setOnlineUsers(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, "users");
      }
    );
    return unsubscribe;
  }, [isOpen, currentUserProfile]);

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-end justify-center md:hidden">
        {/* Backdrop overlay */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => {
            playSound("click");
            onClose();
          }}
          className="absolute inset-0 bg-slate-950/75 backdrop-blur-sm"
        />

        {/* Slidable Bottom Sheet container */}
        <motion.div
          initial={{ y: "100%" }}
          animate={{ y: 0 }}
          exit={{ y: "100%" }}
          transition={{ type: "spring", damping: 30, stiffness: 350 }}
          className="relative w-full max-h-[85vh] bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 rounded-t-[2.5rem] shadow-2xl flex flex-col overflow-hidden z-10"
        >
          {/* Grab Handle/Top Bar */}
          <div className="flex flex-col items-center pt-3 pb-2 shrink-0">
            <div className="w-12 h-1 bg-slate-300 dark:bg-slate-700 rounded-full mb-3" />
            <div className="w-full px-6 flex items-center justify-between">
              <h3 className="font-display font-black text-base text-slate-900 dark:text-slate-100 flex items-center gap-2">
                {activeTab === "guestbook" && (
                  <>
                    <Sparkles className="w-4 h-4 text-indigo-500" />
                    <span>{adminName}'s Sign Board</span>
                  </>
                )}
                {activeTab === "chat" && (
                  <>
                    <MessageSquare className="w-4 h-4 text-sky-500" />
                    <span>Secure Message Box</span>
                  </>
                )}
                {activeTab === "online" && (
                  <>
                    <Users className="w-4 h-4 text-emerald-500" />
                    <span>Online Members ({onlineUsers.length})</span>
                  </>
                )}
              </h3>
              
              <button
                onClick={() => {
                  playSound("click");
                  onClose();
                }}
                className="p-1.5 rounded-full bg-slate-200/60 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 transition-all border-none cursor-pointer"
              >
                <X className="w-4 h-4 text-slate-600 dark:text-slate-300" />
              </button>
            </div>
          </div>

          {/* Sub-Header Tab Switches inside Drawer */}
          <div className="px-4 pb-3 shrink-0">
            <div className="flex bg-slate-200/50 dark:bg-slate-950 p-1 rounded-2xl border border-slate-150 dark:border-slate-800/60">
              <button
                onClick={() => {
                  playSound("click");
                  setActiveTab("guestbook");
                }}
                className={`flex-1 py-2 text-xs font-bold rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer border-none ${
                  activeTab === "guestbook"
                    ? "bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-sm"
                    : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-300"
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Sign Board</span>
              </button>
              
              <button
                onClick={() => {
                  playSound("click");
                  setActiveTab("chat");
                }}
                className={`flex-1 py-2 text-xs font-bold rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer border-none ${
                  activeTab === "chat"
                    ? "bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-sm"
                    : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-300"
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Message Box</span>
              </button>

              <button
                onClick={() => {
                  playSound("click");
                  setActiveTab("online");
                }}
                className={`flex-1 py-2 text-xs font-bold rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer border-none ${
                  activeTab === "online"
                    ? "bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-sm"
                    : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-300"
                }`}
              >
                <div className="relative">
                  <Users className="w-3.5 h-3.5" />
                  <span className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 bg-emerald-500 rounded-full border border-white dark:border-slate-850" />
                </div>
                <span>Online Fans</span>
              </button>
            </div>
          </div>

          {/* Scrolling Content Area */}
          <div className="flex-1 overflow-y-auto pb-8">
            {activeTab === "guestbook" && (
              <div className="p-4">
                <Guestbook
                  isAdmin={isAdmin}
                  currentUserProfile={currentUserProfile}
                  onRequireAuth={onRequireAuth}
                  onCheckBlockedFeature={onCheckBlockedFeature}
                  adminName={adminName}
                  adminSettings={adminSettings}
                />
              </div>
            )}

            {activeTab === "chat" && (
              <div className="p-4">
                <ChatSystem
                  currentUserProfile={currentUserProfile}
                  onOpenAuth={onRequireAuth}
                  onCheckBlockedFeature={onCheckBlockedFeature}
                  adminName={adminName}
                  isAdmin={isAdmin}
                  adminSettings={adminSettings}
                />
              </div>
            )}

            {activeTab === "online" && (
              <div className="p-5 space-y-4">
                <div className="p-4 bg-emerald-500/5 border border-emerald-500/10 rounded-2xl">
                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-emerald-500 flex items-center gap-1.5 mb-1">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    <span>Real-time Active Fans</span>
                  </span>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                    Tap any of the registered members below to instantly open a private end-to-end encrypted support chat.
                  </p>
                </div>

                {onlineUsers.length === 0 ? (
                  <div className="text-center py-16 bg-white dark:bg-slate-950 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-6">
                    <Users className="w-10 h-10 text-slate-300 dark:text-slate-700 mx-auto mb-3" />
                    <p className="text-sm font-bold text-slate-400 dark:text-slate-500">No other fans are online right now</p>
                    <p className="text-xs text-slate-400 mt-1 max-w-xs mx-auto">Invite friends to register, or sign our guestbook board above!</p>
                  </div>
                ) : (
                  <motion.div 
                    initial="hidden"
                    animate="show"
                    variants={{
                      hidden: { opacity: 0 },
                      show: {
                        opacity: 1,
                        transition: {
                          staggerChildren: 0.05
                        }
                      }
                    }}
                    className="grid grid-cols-1 gap-3"
                  >
                    {onlineUsers.map((user) => (
                      <motion.div
                        key={user.uid}
                        variants={{
                          hidden: { opacity: 0, y: 15 },
                          show: { opacity: 1, y: 0 }
                        }}
                        transition={{ type: "spring", stiffness: 300, damping: 25 }}
                        whileHover={{ scale: 1.015 }}
                        className="p-4 bg-white dark:bg-slate-950 border border-slate-150 dark:border-slate-800/80 rounded-2xl flex items-center justify-between shadow-xs hover:shadow-md transition-all duration-200"
                      >
                        <div className="flex items-center gap-3">
                          <div className="relative">
                            <img
                              src={user.photoUrl || "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80"}
                              alt={user.name}
                              className="w-11 h-11 rounded-full object-cover border border-slate-100 dark:border-slate-800"
                            />
                            <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-500 rounded-full border border-white dark:border-slate-950 animate-pulse" />
                          </div>
                          <div>
                            <span className="block font-display font-extrabold text-sm text-slate-900 dark:text-white leading-tight">
                              {user.name}
                            </span>
                            <span className="block text-xs font-mono text-indigo-500">
                              @{user.username}
                            </span>
                          </div>
                        </div>

                        <button
                          onClick={() => {
                            playSound("success");
                            setActiveTab("chat");
                            // Open ChatSystem automatically with selected user.
                            // To facilitate this beautifully, we'll store the desired recipient in sessionStorage 
                            // and let ChatSystem automatically load it.
                            sessionStorage.setItem("farhan_chat_recipient", JSON.stringify(user));
                            // Dispatch custom event to let ChatSystem hear it immediately
                            window.dispatchEvent(new CustomEvent("start-direct-chat", { detail: user }));
                          }}
                          className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-xl transition-all cursor-pointer border-none shadow-xs hover:scale-105 active:scale-95"
                        >
                          Message
                        </button>
                      </motion.div>
                    ))}
                  </motion.div>
                )}
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
