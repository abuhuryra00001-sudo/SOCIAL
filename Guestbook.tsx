import React, { useState, useEffect } from "react";
import { db, auth } from "../firebase";
import { collection, onSnapshot, doc, addDoc, deleteDoc, updateDoc, increment, query, orderBy } from "firebase/firestore";
import { playSound } from "../utils/sound";
import { motion, AnimatePresence } from "motion/react";
import { MessageSquare, Send, Trash2, Heart, Sparkles, Star, Users, ThumbsUp, HelpCircle, Lock } from "lucide-react";
import { UserProfile } from "../types";

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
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

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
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

interface GuestbookProps {
  isAdmin: boolean;
  currentUserProfile: UserProfile | null;
  onRequireAuth: () => void;
  onCheckBlockedFeature?: (featureId: string, label: string) => boolean;
  adminName?: string;
  adminSettings?: any;
}

interface GuestMessage {
  id: string;
  name: string;
  message: string;
  tag: "fan" | "feedback" | "request" | "collab";
  avatar: string;
  createdAt: number;
  reactions: {
    love: number;
    fire: number;
    bravo: number;
    brilliant: number;
  };
}

const BADGES = [
  { char: "🎬", label: "Filmmaker" },
  { char: "📸", label: "Photographer" },
  { char: "🎨", label: "Artist" },
  { char: "✨", label: "Enthusiast" },
  { char: "🌌", label: "Dreamer" }
];

const TAG_DETAILS = {
  fan: { label: "Fan Mail 💖", color: "from-pink-500/10 to-rose-500/10 text-pink-600 dark:text-pink-400 border-pink-200/30 dark:border-pink-900/30" },
  feedback: { label: "Feedback 💬", color: "from-blue-500/10 to-indigo-500/10 text-blue-600 dark:text-blue-400 border-blue-200/30 dark:border-blue-900/30" },
  request: { label: "Request 🎬", color: "from-amber-500/10 to-orange-500/10 text-amber-600 dark:text-amber-400 border-amber-200/30 dark:border-amber-900/30" },
  collab: { label: "Collaboration 🤝", color: "from-emerald-500/10 to-teal-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-200/30 dark:border-emerald-900/30" }
};

export default function Guestbook({ isAdmin, currentUserProfile, onRequireAuth, onCheckBlockedFeature, adminName = "huryra", adminSettings }: GuestbookProps) {
  const [messages, setMessages] = useState<GuestMessage[]>([]);
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [selectedTag, setSelectedTag] = useState<"fan" | "feedback" | "request" | "collab">("fan");
  const [selectedAvatar, setSelectedAvatar] = useState("🎬");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [filterTag, setFilterTag] = useState<"all" | "fan" | "feedback" | "request" | "collab">("all");

  // Keep name synced with the logged-in profile
  useEffect(() => {
    if (currentUserProfile) {
      setName(currentUserProfile.name || currentUserProfile.username);
    } else {
      setName("");
    }
  }, [currentUserProfile]);

  // Load real-time guestbook messages
  useEffect(() => {
    const path = "guestbook";
    const q = query(collection(db, path), orderBy("createdAt", "desc"));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const fetched: GuestMessage[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        fetched.push({
          id: docSnap.id,
          name: data.name || "Anonymous Friend",
          message: data.message || "",
          tag: data.tag || "fan",
          avatar: data.avatar || "🎬",
          createdAt: data.createdAt || Date.now(),
          reactions: data.reactions || { love: 0, fire: 0, bravo: 0, brilliant: 0 }
        });
      });
      setMessages(fetched);
    }, (error) => {
      console.error("Firestore Guestbook load error:", error);
      handleFirestoreError(error, OperationType.LIST, path);
    });

    return unsubscribe;
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (onCheckBlockedFeature?.("guestbook_sign", "Signature Board Sign-in")) {
      return;
    }
    if (!currentUserProfile) {
      onRequireAuth();
      return;
    }
    if (!name.trim() || !message.trim()) return;

    setIsSubmitting(true);
    playSound("click");

    const path = "guestbook";
    try {
      await addDoc(collection(db, path), {
        name: name.trim().slice(0, 40),
        message: message.trim().slice(0, 300),
        tag: selectedTag,
        avatar: selectedAvatar,
        createdAt: Date.now(),
        reactions: {
          love: 0,
          fire: 0,
          bravo: 0,
          brilliant: 0
        }
      });

      playSound("success");
      setMessage("");
    } catch (err) {
      console.error("Failed to post message:", err);
      playSound("error");
      handleFirestoreError(err, OperationType.CREATE, path);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (msgId: string) => {
    if (!window.confirm("Are you sure you want to delete this guestbook message?")) return;
    playSound("delete");
    const path = `guestbook/${msgId}`;
    try {
      await deleteDoc(doc(db, "guestbook", msgId));
    } catch (err) {
      console.error("Failed to delete message:", err);
      playSound("error");
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  const handleReact = async (msgId: string, reactionType: "love" | "fire" | "bravo" | "brilliant") => {
    if (!currentUserProfile) {
      onRequireAuth();
      return;
    }
    playSound("like");
    const path = `guestbook/${msgId}`;
    try {
      const msgRef = doc(db, "guestbook", msgId);
      await updateDoc(msgRef, {
        [`reactions.${reactionType}`]: increment(1)
      });
    } catch (err) {
      console.error("Failed to update reaction:", err);
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const filteredMessages = filterTag === "all" 
    ? messages 
    : messages.filter(m => m.tag === filterTag);

  return (
    <div id="interactive-guestbook-section" className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-16 scroll-mt-24">
      {/* Visual Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between border-b border-slate-150/60 dark:border-slate-800 pb-5 mb-8">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-indigo-500/10 dark:bg-indigo-400/10 text-indigo-600 dark:text-indigo-400 text-xs font-extrabold tracking-wider uppercase rounded-full mb-3.5 border border-indigo-500/20">
            <Users className="w-3.5 h-3.5 animate-pulse" />
            Social Workspace
          </div>
          <h2 className="font-display font-extrabold text-2xl sm:text-4xl tracking-tight text-slate-900 dark:text-slate-100">
            {adminName}'s Studio Guestbook
          </h2>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-1 max-w-xl">
            Join the community of creators! Say hello, request cinematics, offer creative feedback, or pitch dynamic collaborations directly with {adminName} in real-time.
          </p>
        </div>

        {/* Categories filter tags */}
        <div className="flex flex-wrap gap-2 mt-4 md:mt-0">
          <button
            onClick={() => { playSound("click"); setFilterTag("all"); }}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold tracking-wide transition-all cursor-pointer ${
              filterTag === "all"
                ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/10"
                : "bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800"
            }`}
          >
            All Notes
          </button>
          {Object.entries(TAG_DETAILS).map(([key, value]) => (
            <button
              key={key}
              onClick={() => { playSound("click"); setFilterTag(key as any); }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold tracking-wide transition-all cursor-pointer ${
                filterTag === key
                  ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/10"
                  : "bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800"
              }`}
            >
              {value.label.split(" ")[0]}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Side: Dynamic message submission form */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-150/80 dark:border-slate-800/80 rounded-3xl p-6 shadow-xl relative overflow-hidden">
          {/* Subtle background glow */}
          <div className="absolute right-0 top-0 -mt-16 -mr-16 w-36 h-36 rounded-full bg-indigo-500/5 blur-2xl pointer-events-none" />

          <h3 className="font-display font-extrabold text-lg sm:text-xl text-slate-900 dark:text-slate-100 mb-5 flex items-center gap-2">
            <MessageSquare className="w-5 h-5 text-indigo-500" />
            Sign the Board
          </h3>

          {(() => {
            const isGuestbookBlocked = !isAdmin && adminSettings?.blockedUntil?.["guestbook_sign"] > Date.now();
            if (isGuestbookBlocked) {
              const blockedUntil = adminSettings?.blockedUntil?.["guestbook_sign"] || 0;
              return (
                <div className="space-y-4 py-8 text-center flex flex-col items-center justify-center">
                  <div className="w-14 h-14 bg-rose-500/10 border border-rose-500/20 rounded-2xl flex items-center justify-center mb-2">
                    <Lock className="w-6 h-6 text-rose-500 animate-pulse" />
                  </div>
                  <h4 className="font-display font-black text-sm text-slate-850 dark:text-slate-100 uppercase tracking-tight">
                    Posting Temporarily Locked
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs leading-relaxed">
                    The Interactive Signature Board is temporarily locked by administrator curation. Access will resume in real-time.
                  </p>
                  <div className="mt-4 px-3 py-1.5 bg-rose-500/5 border border-rose-500/10 rounded-xl text-[10px] font-mono font-bold text-rose-500 inline-block">
                    Unlocks at: {new Date(blockedUntil).toLocaleTimeString()}
                  </div>
                </div>
              );
            }

            return null;
          })()}

          {/* We keep the form as is, but if guestbook is blocked, we don't display the form elements at all */}
          {!(!isAdmin && adminSettings?.blockedUntil?.["guestbook_sign"] > Date.now()) && (
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Input Name */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-1.5">
                  Your Name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  onFocus={(e) => {
                    if (!currentUserProfile) {
                      e.preventDefault();
                      onRequireAuth();
                    }
                  }}
                  onClick={(e) => {
                    if (!currentUserProfile) {
                      e.preventDefault();
                      onRequireAuth();
                    }
                  }}
                  disabled={!!currentUserProfile}
                  placeholder={currentUserProfile ? "" : "e.g. Alex Carter (Login to Sign)"}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 rounded-xl px-4 py-2.5 text-sm font-semibold transition-all text-slate-900 dark:text-white placeholder:text-slate-400 disabled:opacity-85"
                />
              </div>

            {/* Choose Avatar Badge */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-1.5">
                Creative Avatar
              </label>
              <div className="flex flex-wrap gap-2.5">
                {BADGES.map((badge) => (
                  <button
                    key={badge.char}
                    type="button"
                    onClick={() => {
                      if (!currentUserProfile) {
                        onRequireAuth();
                        return;
                      }
                      playSound("click");
                      setSelectedAvatar(badge.char);
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold tracking-wide border transition-all flex items-center gap-1.5 cursor-pointer ${
                      selectedAvatar === badge.char
                        ? "bg-indigo-600 text-white border-indigo-600 shadow-md shadow-indigo-600/15"
                        : "bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-900"
                    }`}
                  >
                    <span className="text-sm">{badge.char}</span>
                    <span>{badge.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Choose tag category */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-1.5">
                Purpose Tag
              </label>
              <div className="grid grid-cols-2 gap-2">
                {Object.entries(TAG_DETAILS).map(([key, details]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      if (!currentUserProfile) {
                        onRequireAuth();
                        return;
                      }
                      playSound("click");
                      setSelectedTag(key as any);
                    }}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold text-left transition-all cursor-pointer flex items-center justify-between ${
                      selectedTag === key
                        ? "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500 shadow-sm font-black"
                        : "bg-slate-50 dark:bg-slate-950 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-900"
                    }`}
                  >
                    <span>{details.label}</span>
                    {selectedTag === key && <span className="w-1.5 h-1.5 rounded-full bg-indigo-500" />}
                  </button>
                ))}
              </div>
            </div>

            {/* Textarea Message */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  Message
                </label>
                <span className="text-[10px] font-mono font-bold text-slate-400">
                  {message.length}/300
                </span>
              </div>
              <textarea
                required
                rows={3}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                onFocus={(e) => {
                  if (!currentUserProfile) {
                    e.preventDefault();
                    onRequireAuth();
                  }
                }}
                onClick={(e) => {
                  if (!currentUserProfile) {
                    e.preventDefault();
                    onRequireAuth();
                  }
                }}
                placeholder={currentUserProfile ? "Share your inspiration, leave a high-fidelity greeting, or suggest a new cinematics theme..." : "Please log in/sign up to leave a message."}
                maxLength={300}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 rounded-xl px-4 py-2.5 text-sm font-medium transition-all text-slate-900 dark:text-white placeholder:text-slate-400 resize-none"
              />
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-500 disabled:bg-indigo-700/60 text-white rounded-xl text-xs font-bold tracking-wide uppercase transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer border-none"
            >
              {isSubmitting ? (
                <>
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  Publishing...
                </>
              ) : (
                <>
                  <Send className="w-3.5 h-3.5" />
                  {currentUserProfile ? `Send Note to ${adminName}` : "Login to Send Note"}
                </>
              )}
            </button>
          </form>
          )}
        </div>

        {/* Right Side: Scrollable Notes stream */}
        <div className="lg:col-span-7 h-[520px] overflow-y-auto pr-2 space-y-4 scrollbar-thin scrollbar-thumb-slate-200 dark:scrollbar-thumb-slate-800 scrollbar-track-transparent">
          <AnimatePresence mode="popLayout">
            {filteredMessages.length === 0 ? (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="h-full flex flex-col items-center justify-center text-center p-8 bg-slate-50/50 dark:bg-slate-900/10 border border-dashed border-slate-200 dark:border-slate-800 rounded-3xl"
              >
                <HelpCircle className="w-10 h-10 text-slate-300 dark:text-slate-700 mb-3" />
                <h4 className="font-display font-bold text-slate-700 dark:text-slate-300">No Messages Yet</h4>
                <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">
                  Be the very first elite creator to sign {adminName}'s interactive board!
                </p>
              </motion.div>
            ) : (
              filteredMessages.map((msg) => {
                const tagDetail = TAG_DETAILS[msg.tag] || TAG_DETAILS.fan;
                return (
                  <motion.div
                    key={msg.id}
                    layout
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    className="relative p-5 bg-white dark:bg-slate-900 border border-slate-150/70 dark:border-slate-800/80 rounded-2xl shadow-sm hover:shadow-md transition-all group"
                  >
                    {/* Header line */}
                    <div className="flex items-start justify-between gap-3 mb-2.5">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-full bg-indigo-500/10 dark:bg-indigo-500/20 flex items-center justify-center text-lg shadow-sm border border-indigo-500/10">
                          {msg.avatar}
                        </div>
                        <div>
                          <h4 className="font-display font-extrabold text-sm text-slate-800 dark:text-slate-200 leading-none">
                            {msg.name}
                          </h4>
                          <span className="text-[9px] text-slate-400 dark:text-slate-500 font-mono mt-1 block">
                            {new Date(msg.createdAt).toLocaleDateString(undefined, { 
                              month: "short", 
                              day: "numeric", 
                              hour: "2-digit", 
                              minute: "2-digit" 
                            })}
                          </span>
                        </div>
                      </div>

                      {/* Tag style */}
                      <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border bg-gradient-to-br uppercase shrink-0 ${tagDetail.color}`}>
                        {tagDetail.label}
                      </span>
                    </div>

                    {/* Message Body */}
                    <p className="text-slate-600 dark:text-slate-300 text-xs leading-relaxed font-sans whitespace-pre-wrap break-words">
                      {msg.message}
                    </p>

                    {/* Reactions & Admin Delete Controls */}
                    <div className="flex items-center justify-between gap-4 mt-4 pt-3.5 border-t border-slate-100 dark:border-slate-800/60">
                      {/* Social Reaction Buttons */}
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleReact(msg.id, "love")}
                          className="px-2.5 py-1 bg-slate-50 dark:bg-slate-950 border border-slate-150 dark:border-slate-850 hover:bg-rose-50 dark:hover:bg-rose-950/20 text-slate-500 hover:text-rose-500 rounded-lg text-[10px] font-bold tracking-wide transition-all cursor-pointer flex items-center gap-1.5"
                        >
                          <span>❤️</span>
                          <span className="font-mono">{msg.reactions.love || 0}</span>
                        </button>
                        <button
                          onClick={() => handleReact(msg.id, "fire")}
                          className="px-2.5 py-1 bg-slate-50 dark:bg-slate-950 border border-slate-150 dark:border-slate-850 hover:bg-amber-50 dark:hover:bg-amber-950/20 text-slate-500 hover:text-amber-500 rounded-lg text-[10px] font-bold tracking-wide transition-all cursor-pointer flex items-center gap-1.5"
                        >
                          <span>🔥</span>
                          <span className="font-mono">{msg.reactions.fire || 0}</span>
                        </button>
                        <button
                          onClick={() => handleReact(msg.id, "bravo")}
                          className="px-2.5 py-1 bg-slate-50 dark:bg-slate-950 border border-slate-150 dark:border-slate-850 hover:bg-emerald-50 dark:hover:bg-emerald-950/20 text-slate-500 hover:text-emerald-500 rounded-lg text-[10px] font-bold tracking-wide transition-all cursor-pointer flex items-center gap-1.5"
                        >
                          <span>👏</span>
                          <span className="font-mono">{msg.reactions.bravo || 0}</span>
                        </button>
                        <button
                          onClick={() => handleReact(msg.id, "brilliant")}
                          className="px-2.5 py-1 bg-slate-50 dark:bg-slate-950 border border-slate-150 dark:border-slate-850 hover:bg-indigo-50 dark:hover:bg-indigo-950/20 text-slate-500 hover:text-indigo-500 rounded-lg text-[10px] font-bold tracking-wide transition-all cursor-pointer flex items-center gap-1.5"
                        >
                          <span>💡</span>
                          <span className="font-mono">{msg.reactions.brilliant || 0}</span>
                        </button>
                      </div>

                      {/* Admin moderate delete */}
                      {isAdmin && (
                        <button
                          onClick={() => handleDelete(msg.id)}
                          className="p-1.5 bg-rose-500/10 hover:bg-rose-500 text-rose-500 hover:text-white rounded-lg transition-all border border-rose-500/20 cursor-pointer"
                          title="Moderate/Delete Message"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </motion.div>
                );
              })
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
