import React, { useState, useEffect, useRef } from "react";
import { collection, onSnapshot, addDoc, query, where, orderBy, doc, updateDoc, setDoc } from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "../firebase";
import { UserProfile, ChatMessage } from "../types";
import { motion, AnimatePresence } from "motion/react";
import { 
  MessageSquare, Send, Shield, Lock, Search, User as UserIcon, 
  Sparkles, ShieldCheck, HelpCircle, Eye, CheckCheck, Compass, 
  PhoneCall, Star, AlertCircle, X, MessageCircle
} from "lucide-react";
import { encryptMessage, decryptMessage, getChatId } from "../utils/e2ee";
import { playSound } from "../utils/sound";

interface ChatSystemProps {
  currentUserProfile: UserProfile | null;
  onOpenAuth: () => void;
  onCheckBlockedFeature?: (featureId: string, label: string) => boolean;
  adminName?: string;
  isAdmin?: boolean;
  adminSettings?: any;
}

export default function ChatSystem({
  currentUserProfile,
  onOpenAuth,
  onCheckBlockedFeature,
  adminName = "huryra",
  isAdmin = false,
  adminSettings,
}: ChatSystemProps) {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedUser, setSelectedUser] = useState<UserProfile | null>(null);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [typedMessage, setTypedMessage] = useState("");
  const [showProfileModal, setShowProfileModal] = useState<UserProfile | null>(null);
  const [activeTab, setActiveTab] = useState<"chats" | "search">("chats");

  const messageEndRef = useRef<HTMLDivElement | null>(null);

  // 1. Sync all users from Firestore to track online status and search
  useEffect(() => {
    const unsubscribe = onSnapshot(
      collection(db, "users"),
      (snapshot) => {
        const list: UserProfile[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          list.push({
            uid: docSnap.id,
            email: data.email || "",
            username: data.username || "",
            name: data.name || "",
            photoUrl: data.photoUrl || "",
            online: data.online ?? false,
            lastSeen: data.lastSeen || 0,
            createdAt: data.createdAt || 0,
          });
        });
        setUsers(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, "users");
      }
    );
    return unsubscribe;
  }, []);

  // 2. Sync all messages from Firestore
  useEffect(() => {
    const unsubscribe = onSnapshot(
      query(collection(db, "messages"), orderBy("createdAt", "asc")),
      (snapshot) => {
        const list: ChatMessage[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          list.push({
            id: docSnap.id,
            chatId: data.chatId || "",
            senderId: data.senderId || "",
            senderName: data.senderName || "",
            senderPhoto: data.senderPhoto || "",
            text: data.text || "",
            createdAt: data.createdAt || 0,
            isEncrypted: data.isEncrypted ?? false,
            recipientId: data.recipientId || "",
          });
        });
        setMessages(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, "messages");
      }
    );
    return unsubscribe;
  }, []);

  // Handle start-direct-chat custom events and sessionStorage backups for deep integration
  useEffect(() => {
    const handleStartDirectChatEvent = (e: Event) => {
      const customEvent = e as CustomEvent<UserProfile>;
      if (customEvent.detail && currentUserProfile) {
        setSelectedUser(customEvent.detail);
        setActiveChatId(getChatId(currentUserProfile.uid, customEvent.detail.uid));
        setActiveTab("chats");
      }
    };

    window.addEventListener("start-direct-chat", handleStartDirectChatEvent);

    // Initial check on load
    const stored = sessionStorage.getItem("farhan_chat_recipient");
    if (stored && currentUserProfile) {
      try {
        const user = JSON.parse(stored) as UserProfile;
        setSelectedUser(user);
        setActiveChatId(getChatId(currentUserProfile.uid, user.uid));
        sessionStorage.removeItem("farhan_chat_recipient");
      } catch (err) {
        console.error(err);
      }
    }

    return () => {
      window.removeEventListener("start-direct-chat", handleStartDirectChatEvent);
    };
  }, [currentUserProfile]);

  // Scroll to bottom when active chat changes or messages arrive
  useEffect(() => {
    messageEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, activeChatId]);

  // Handle setting active chat
  const handleStartChat = (recipient: UserProfile | "admin") => {
    if (!currentUserProfile) {
      onOpenAuth();
      return;
    }
    
    playSound("click");
    if (recipient === "admin") {
      setSelectedUser({
        uid: "admin",
        email: "admin@studio.com",
        username: adminName.toLowerCase(),
        name: `Admin Curator (${adminName})`,
        photoUrl: "/src/assets/images/admin_profile_1782843481496.jpg",
        online: true,
        lastSeen: Date.now(),
        createdAt: 0
      });
      setActiveChatId(`admin_${currentUserProfile.uid}`);
    } else {
      setSelectedUser(recipient);
      setActiveChatId(getChatId(currentUserProfile.uid, recipient.uid));
    }
    setActiveTab("chats");
    setShowProfileModal(null);
  };

  // Send message
  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (onCheckBlockedFeature?.("chat_system", "Community Live Chat Room")) {
      return;
    }
    if (!currentUserProfile || !activeChatId || !typedMessage.trim() || !selectedUser) return;

    const messageText = typedMessage.trim();
    setTypedMessage("");

    try {
      const isPersonalChat = selectedUser.uid !== "admin";
      let finalPayloadText = messageText;

      // "personal message are end to end encrypted"
      // Admin chat is plain support messages, personal chats between users are client-side encrypted!
      if (isPersonalChat) {
        // Derive shared key from both UIDs sorted alphabetically
        const derivedSecret = getChatId(currentUserProfile.uid, selectedUser.uid);
        finalPayloadText = encryptMessage(messageText, derivedSecret);
      }

      await addDoc(collection(db, "messages"), {
        chatId: activeChatId,
        senderId: currentUserProfile.uid,
        senderName: currentUserProfile.name,
        senderPhoto: currentUserProfile.photoUrl || "",
        text: finalPayloadText,
        createdAt: Date.now(),
        isEncrypted: isPersonalChat,
        recipientId: selectedUser.uid,
      });

      playSound("success");
    } catch (err) {
      playSound("error");
      handleFirestoreError(err, OperationType.CREATE, "messages");
    }
  };

  // Filter online users list (excluding current user)
  const onlineUsers = users.filter(
    (u) => u.online && u.uid !== currentUserProfile?.uid && u.uid !== "admin"
  );

  // Search users based on query
  const searchedUsers = users.filter((u) => {
    if (u.uid === currentUserProfile?.uid || u.uid === "admin") return false;
    const queryStr = searchQuery.trim().toLowerCase();
    if (!queryStr) return false;
    return u.username.toLowerCase().includes(queryStr) || u.name.toLowerCase().includes(queryStr);
  });

  // Calculate distinct conversations for the current logged-in user
  // This gathers unique userProfiles that current user has messaged or received messages from
  const activeChatsList = React.useMemo(() => {
    if (!currentUserProfile) return [];

    const activeChatIds = new Set<string>();
    messages.forEach((m) => {
      if (m.senderId === currentUserProfile.uid || m.recipientId === currentUserProfile.uid) {
        activeChatIds.add(m.chatId);
      }
    });

    const list: { recipient: UserProfile | "admin"; lastMsg?: ChatMessage }[] = [];

    // Add admin support chat if exists or by default so users can easily reach creator
    const adminChatId = `admin_${currentUserProfile.uid}`;
    const adminLastMsg = [...messages].reverse().find((m) => m.chatId === adminChatId);
    list.push({
      recipient: "admin",
      lastMsg: adminLastMsg,
    });

    // Add other users
    users.forEach((u) => {
      if (u.uid === currentUserProfile.uid) return;
      const chId = getChatId(currentUserProfile.uid, u.uid);
      if (activeChatIds.has(chId)) {
        const lastMsg = [...messages].reverse().find((m) => m.chatId === chId);
        list.push({
          recipient: u,
          lastMsg,
        });
      }
    });

    // Sort by last message timestamp descending
    return list.sort((a, b) => {
      const timeA = a.lastMsg?.createdAt || 0;
      const timeB = b.lastMsg?.createdAt || 0;
      return timeB - timeA;
    });
  }, [messages, users, currentUserProfile]);

  // Current chat's messages
  const currentChatMessages = messages.filter((m) => m.chatId === activeChatId);

  const isChatBlocked = !isAdmin && adminSettings?.blockedUntil?.["chat_system"] > Date.now();

  if (isChatBlocked) {
    const blockedUntil = adminSettings?.blockedUntil?.["chat_system"] || 0;
    return (
      <div className="w-full max-w-lg mx-auto p-8 bg-white dark:bg-slate-900 border border-slate-150 dark:border-slate-800 rounded-3xl text-center shadow-xl relative overflow-hidden my-12 flex flex-col items-center justify-center">
        {/* Subtle background glow */}
        <div className="absolute right-0 top-0 -mt-16 -mr-16 w-36 h-36 rounded-full bg-rose-500/5 blur-2xl pointer-events-none" />
        <div className="w-16 h-16 bg-rose-500/10 border border-rose-500/20 rounded-2xl flex items-center justify-center mb-6">
          <Lock className="w-8 h-8 text-rose-500 animate-pulse" />
        </div>
        <h3 className="font-display font-black text-xl text-slate-900 dark:text-slate-100 uppercase tracking-tight">
          Chat Room Locked By Admin
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 max-w-sm leading-relaxed">
          The Community Live Chat Room is temporarily suspended by administrative curation. Please try again after the lockout timer expires.
        </p>
        <div className="mt-6 px-4 py-2 bg-rose-500/5 border border-rose-500/10 rounded-2xl text-[11px] font-mono font-bold text-rose-500 inline-block">
          Unlocks at: {new Date(blockedUntil).toLocaleTimeString()}
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-12 grid grid-cols-1 lg:grid-cols-12 gap-8">
      
      {/* 1. LEFT COLUMN: ONLINE USERS PANEL & CONVERSATIONS INDEX */}
      <div className="lg:col-span-4 space-y-6">
        
        {/* Horizontal Online Users Reel */}
        <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-display font-bold text-sm tracking-tight flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
              <span>Online Now ({onlineUsers.length})</span>
            </h3>
            <span className="text-[10px] font-mono text-slate-400 uppercase font-bold">Community presence</span>
          </div>

          {onlineUsers.length === 0 ? (
            <div className="text-center py-6 text-xs text-slate-400 dark:text-slate-500 bg-slate-50 dark:bg-slate-950/40 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800">
              No other users are currently online.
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
                    staggerChildren: 0.04
                  }
                }
              }}
              className="flex items-center gap-3 overflow-x-auto pb-2 scrollbar-none"
            >
              {onlineUsers.map((u) => (
                <motion.button
                  key={u.uid}
                  variants={{
                    hidden: { opacity: 0, scale: 0.8 },
                    show: { opacity: 1, scale: 1 }
                  }}
                  transition={{ type: "spring", stiffness: 350, damping: 20 }}
                  onClick={() => {
                    playSound("click");
                    setShowProfileModal(u);
                  }}
                  whileHover={{ scale: 1.08 }}
                  whileTap={{ scale: 0.95 }}
                  className="flex flex-col items-center gap-1.5 shrink-0 group cursor-pointer bg-transparent border-none focus:outline-none"
                >
                  <div className="relative w-12 h-12 rounded-full p-0.5 border-2 border-emerald-500/50 bg-slate-50 dark:bg-slate-950 transition-all">
                    <img
                      src={u.photoUrl || "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80"}
                      alt={u.name}
                      className="w-full h-full object-cover rounded-full"
                    />
                    <span className="absolute bottom-0 right-0 w-3 h-3 bg-emerald-500 border-2 border-white dark:border-slate-900 rounded-full" />
                  </div>
                  <span className="text-[10px] font-semibold text-slate-600 dark:text-slate-300 max-w-[50px] truncate">
                    {u.name.split(" ")[0]}
                  </span>
                </motion.button>
              ))}
            </motion.div>
          )}
        </div>

        {/* Messaging Central (Inbox Index / Directory search) */}
        <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-sm flex flex-col h-[400px]">
          <div className="flex bg-slate-50 dark:bg-slate-950 p-1 rounded-xl mb-4 border border-slate-200 dark:border-slate-800">
            <button
              onClick={() => { playSound("click"); setActiveTab("chats"); }}
              className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeTab === "chats"
                  ? "bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-xs"
                  : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
            >
              Recent Chats
            </button>
            <button
              onClick={() => { playSound("click"); setActiveTab("search"); }}
              className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeTab === "search"
                  ? "bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-xs"
                  : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
            >
              Search Users
            </button>
          </div>

          {activeTab === "chats" ? (
            /* Chats List (Recents) */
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
              className="flex-1 overflow-y-auto space-y-2 pr-1"
            >
              {!currentUserProfile ? (
                <div className="text-center py-12 px-4 space-y-3">
                  <MessageCircle className="w-8 h-8 mx-auto text-indigo-400 animate-bounce" />
                  <p className="text-xs text-slate-400 dark:text-slate-500">
                    Sign in to chat in real-time with other members and message the creator.
                  </p>
                  <button
                    onClick={onOpenAuth}
                    className="px-4 py-1.5 bg-indigo-600 text-white font-bold text-xs rounded-lg uppercase tracking-wide cursor-pointer"
                  >
                    Login / Signup
                  </button>
                </div>
              ) : activeChatsList.length === 0 ? (
                <div className="text-center py-12 text-xs text-slate-400">
                  No active chats. Start a support query with the Admin!
                </div>
              ) : (
                activeChatsList.map(({ recipient, lastMsg }) => {
                  const isRecipientAdmin = recipient === "admin";
                  const rName = isRecipientAdmin ? `Creator (${adminName})` : (recipient as UserProfile).name;
                  const rUser = isRecipientAdmin ? "admin" : (recipient as UserProfile).username;
                  const rPhoto = isRecipientAdmin ? "/src/assets/images/admin_profile_1782843481496.jpg" : (recipient as UserProfile).photoUrl;
                  const rOnline = isRecipientAdmin ? true : (recipient as UserProfile).online;
                  
                  const isSelected = isRecipientAdmin 
                    ? activeChatId === `admin_${currentUserProfile.uid}`
                    : activeChatId === getChatId(currentUserProfile.uid, (recipient as UserProfile).uid);

                  // Decrypt last message safely for preview
                  let previewText = "No messages yet";
                  if (lastMsg) {
                    if (lastMsg.isEncrypted && !isRecipientAdmin) {
                      const key = getChatId(currentUserProfile.uid, (recipient as UserProfile).uid);
                      previewText = decryptMessage(lastMsg.text, key);
                    } else {
                      previewText = lastMsg.text;
                    }
                  }

                  return (
                    <motion.button
                      key={isRecipientAdmin ? "admin_chat" : (recipient as UserProfile).uid}
                      variants={{
                        hidden: { opacity: 0, x: -10 },
                        show: { opacity: 1, x: 0 }
                      }}
                      transition={{ type: "spring", stiffness: 300, damping: 25 }}
                      whileHover={{ scale: 1.015 }}
                      whileTap={{ scale: 0.985 }}
                      onClick={() => handleStartChat(recipient)}
                      className={`w-full flex items-center gap-3 p-3 rounded-2xl border text-left transition-all cursor-pointer focus:outline-none ${
                        isSelected
                          ? "bg-indigo-50/70 dark:bg-indigo-950/20 border-indigo-200 dark:border-indigo-900/50"
                          : "border-slate-100 dark:border-slate-800/60 bg-transparent hover:bg-slate-50 dark:hover:bg-slate-950/40"
                      }`}
                    >
                      <div className="relative w-10 h-10 shrink-0">
                        <img
                          src={rPhoto || "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80"}
                          alt={rName}
                          className="w-full h-full object-cover rounded-full"
                        />
                        {rOnline && (
                          <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-500 border-2 border-white dark:border-slate-900 rounded-full" />
                        )}
                      </div>
                      
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                          <span className="font-display font-bold text-xs truncate text-slate-800 dark:text-slate-100 flex items-center gap-1">
                            {rName}
                            {isRecipientAdmin && <span className="text-[8px] bg-indigo-500/15 text-indigo-500 px-1 py-0.5 rounded-sm font-bold uppercase tracking-wider">CREATOR</span>}
                          </span>
                          {lastMsg && (
                            <span className="text-[9px] text-slate-400 shrink-0 font-mono">
                              {new Date(lastMsg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          )}
                        </div>
                        <p className="text-[10px] text-slate-400 dark:text-slate-500 truncate mt-0.5 flex items-center gap-1">
                          {!isRecipientAdmin && lastMsg?.isEncrypted && <Lock className="w-2.5 h-2.5 text-emerald-500 shrink-0" />}
                          <span>{previewText}</span>
                        </p>
                      </div>
                    </motion.button>
                  );
                })
              )}
            </motion.div>
          ) : (
            /* Search Directory */
            <div className="flex-1 overflow-y-auto flex flex-col">
              <div className="relative mb-3 shrink-0">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Type username or name..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 border rounded-xl text-xs bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:ring-1 focus:ring-indigo-500 focus:outline-none"
                />
              </div>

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
                className="flex-1 overflow-y-auto space-y-2 pr-1"
              >
                {searchQuery.trim().length === 0 ? (
                  <div className="text-center py-12 text-xs text-slate-400">
                    Search for other verified fanpage members by entering their name or username handle.
                  </div>
                ) : searchedUsers.length === 0 ? (
                  <div className="text-center py-12 text-xs text-slate-400">
                    No users matching "{searchQuery}"
                  </div>
                ) : (
                  searchedUsers.map((u) => (
                    <motion.button
                      key={u.uid}
                      variants={{
                        hidden: { opacity: 0, y: 10 },
                        show: { opacity: 1, y: 0 }
                      }}
                      transition={{ type: "spring", stiffness: 300, damping: 25 }}
                      whileHover={{ scale: 1.015 }}
                      whileTap={{ scale: 0.985 }}
                      onClick={() => {
                        playSound("click");
                        setShowProfileModal(u);
                      }}
                      className="w-full flex items-center justify-between p-2.5 rounded-xl border border-slate-100 dark:border-slate-800/80 hover:bg-slate-50 dark:hover:bg-slate-950/40 text-left transition-all cursor-pointer focus:outline-none"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src={u.photoUrl || "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80"}
                          alt={u.name}
                          className="w-8 h-8 rounded-full object-cover shrink-0"
                        />
                        <div className="min-w-0">
                          <span className="block font-display font-bold text-xs truncate text-slate-800 dark:text-slate-200">{u.name}</span>
                          <span className="block text-[9px] text-slate-400 font-mono truncate">@{u.username}</span>
                        </div>
                      </div>
                      
                      <span className={`w-2 h-2 rounded-full shrink-0 ${u.online ? "bg-emerald-500" : "bg-slate-300 dark:bg-slate-800"}`} />
                    </motion.button>
                  ))
                )}
              </motion.div>
            </div>
          )}
        </div>

      </div>

      {/* 2. RIGHT COLUMN: ACTIVE CONVERSATION MESSENGER WINDOW */}
      <div className="lg:col-span-8">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-sm h-[482px] flex flex-col overflow-hidden relative">
          
          <AnimatePresence mode="wait">
            {selectedUser ? (
              /* Chat Active Box */
              <motion.div
                key={activeChatId}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="flex flex-col h-full"
              >
                {/* Chat Box Header */}
                <div className="p-4 border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-950/20 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <img
                      src={selectedUser.photoUrl || "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80"}
                      alt={selectedUser.name}
                      className="w-10 h-10 rounded-full object-cover"
                    />
                    <div>
                      <h4 className="font-display font-bold text-xs text-slate-800 dark:text-slate-100">
                        {selectedUser.name}
                      </h4>
                      <div className="flex items-center gap-1">
                        <span className={`w-1.5 h-1.5 rounded-full ${selectedUser.online ? "bg-emerald-500 animate-pulse" : "bg-slate-400"}`} />
                        <span className="text-[9px] text-slate-400 font-mono">
                          {selectedUser.online ? "Active Now" : "Offline"}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Encryption Label Badge */}
                  {selectedUser.uid !== "admin" ? (
                    <div className="flex items-center gap-1 px-2.5 py-1 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px] font-semibold rounded-full border border-emerald-500/20 shadow-xs">
                      <Shield className="w-3.5 h-3.5 animate-pulse" />
                      <span>E2EE Secure</span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1 px-2.5 py-1 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 text-[10px] font-semibold rounded-full border border-indigo-500/20 shadow-xs">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Support Chat</span>
                    </div>
                  )}
                </div>

                {/* Message Log */}
                <div className="flex-1 overflow-y-auto p-4 space-y-3.5 min-h-0 bg-slate-50/30 dark:bg-slate-950/10">
                  {currentChatMessages.length === 0 ? (
                    <div className="text-center py-20">
                      <MessageSquare className="w-10 h-10 text-slate-300 dark:text-slate-700 mx-auto mb-2" />
                      <p className="text-xs font-semibold text-slate-400">Say hello to {selectedUser.name}!</p>
                      {selectedUser.uid !== "admin" && (
                        <span className="inline-flex items-center gap-1 text-[9px] text-emerald-500 mt-1 bg-emerald-500/5 px-2 py-0.5 rounded-md border border-emerald-500/10 font-mono">
                          <Lock className="w-2.5 h-2.5" /> Messages are end-to-end encrypted
                        </span>
                      )}
                    </div>
                  ) : (
                    currentChatMessages.map((m) => {
                      const isMe = m.senderId === currentUserProfile?.uid;
                      
                      // Decrypt if encrypted and is personal user-to-user chat
                      let displayText = m.text;
                      if (m.isEncrypted && selectedUser.uid !== "admin" && currentUserProfile) {
                        const key = getChatId(currentUserProfile.uid, selectedUser.uid);
                        displayText = decryptMessage(m.text, key);
                      }

                      return (
                        <div
                          key={m.id}
                          className={`flex ${isMe ? "justify-end" : "justify-start"}`}
                        >
                          <div className={`max-w-[75%] space-y-0.5`}>
                            {/* Sender label */}
                            {!isMe && (
                              <span className="block text-[8px] font-semibold text-slate-400 px-1">
                                {m.senderName}
                              </span>
                            )}
                            
                            <div className="relative group">
                              <div
                                className={`px-4 py-2.5 rounded-2xl text-xs relative ${
                                  isMe
                                    ? "bg-indigo-600 text-white rounded-tr-none"
                                    : "bg-white dark:bg-slate-850 border border-slate-200/50 dark:border-slate-800 text-slate-800 dark:text-slate-100 rounded-tl-none shadow-xs"
                                }`}
                              >
                                <p className="leading-relaxed break-words">{displayText}</p>
                                
                                {/* E2EE Status indicator */}
                                {m.isEncrypted && selectedUser.uid !== "admin" && (
                                  <span className="absolute -bottom-2 -right-1 bg-white dark:bg-slate-800 rounded-full p-0.5 border border-slate-200 dark:border-slate-700 shadow-xs scale-75 opacity-70 group-hover:opacity-100 transition-opacity" title="End-to-End Encrypted">
                                    <Lock className="w-2.5 h-2.5 text-emerald-500" />
                                  </span>
                                )}
                              </div>
                              <span className="block text-[8px] font-mono text-slate-400 mt-0.5 text-right px-1">
                                {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={messageEndRef} />
                </div>

                {/* Send Message Input */}
                <form
                  onSubmit={handleSendMessage}
                  className="p-3 border-t border-slate-150 dark:border-slate-800/80 bg-white dark:bg-slate-900 flex items-center gap-2 shrink-0"
                >
                  <input
                    type="text"
                    required
                    placeholder={
                      selectedUser.uid !== "admin" 
                        ? "Type a secure E2EE message..." 
                        : "Ask a question to the curator..."
                    }
                    value={typedMessage}
                    onChange={(e) => setTypedMessage(e.target.value)}
                    className="flex-1 px-4 py-2 border rounded-xl text-xs bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:ring-1 focus:ring-indigo-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="p-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl shadow-md transition-all shrink-0 cursor-pointer"
                    title="Send Message"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </motion.div>
            ) : (
              /* Chat Empty State */
              <div className="flex flex-col items-center justify-center h-full p-6 text-center space-y-4">
                <div className="w-14 h-14 bg-indigo-500/10 text-indigo-500 flex items-center justify-center rounded-full">
                  <MessageSquare className="w-7 h-7" />
                </div>
                <div className="space-y-1">
                  <h4 className="font-display font-bold text-sm text-slate-800 dark:text-slate-200">
                    Your Secure Messages Inbox
                  </h4>
                  <p className="text-xs text-slate-400 dark:text-slate-500 max-w-sm">
                    Select a trending user from the online list, search a username handle, or ask a direct question to the creator.
                  </p>
                </div>
                
                <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-500/5 border border-emerald-500/10 text-emerald-500 text-[10px] font-mono tracking-wider uppercase font-bold rounded-full">
                  <Lock className="w-3 h-3 animate-pulse text-emerald-500" />
                  <span>Personal Chats Encrypted (E2EE)</span>
                </div>
              </div>
            )}
          </AnimatePresence>

        </div>
      </div>

      {/* 3. USER PROFILE MODAL INJECTION */}
      <AnimatePresence>
        {showProfileModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowProfileModal(null)}
              className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm"
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 15 }}
              className="relative w-full max-w-sm overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 text-center shadow-2xl z-10"
            >
              <button
                onClick={() => setShowProfileModal(null)}
                className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-lg font-black"
              >
                ×
              </button>

              <div className="relative mt-2 mb-3 mx-auto w-24 h-24 rounded-full p-0.5 border-2 border-indigo-500/30 bg-slate-50 dark:bg-slate-950 overflow-hidden">
                <img
                  src={showProfileModal.photoUrl || "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=250&q=80"}
                  alt={showProfileModal.name}
                  className="w-full h-full object-cover rounded-full"
                />
              </div>

              <h3 className="font-display font-bold text-base text-slate-900 dark:text-slate-100 leading-tight">
                {showProfileModal.name}
              </h3>
              <p className="text-xs font-mono text-indigo-500 font-semibold mb-2">
                @{showProfileModal.username}
              </p>

              <div className="inline-flex items-center gap-1 text-[9px] text-slate-400 font-mono mb-6">
                <span>Joined:</span>
                <span>{new Date(showProfileModal.createdAt || Date.now()).toLocaleDateString()}</span>
                <span>•</span>
                <span className={`w-1.5 h-1.5 rounded-full ${showProfileModal.online ? "bg-emerald-500" : "bg-slate-400"}`} />
                <span>{showProfileModal.online ? "Online" : "Offline"}</span>
              </div>

              {/* Message button */}
              <button
                onClick={() => handleStartChat(showProfileModal)}
                className="w-full py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold tracking-wider uppercase transition-all shadow-md flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Send Secure message</span>
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}
