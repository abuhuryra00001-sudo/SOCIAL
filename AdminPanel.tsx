import React, { useState, useEffect, useRef } from "react";
import { Post, SlideItem, AdminSettings, UserProfile, ChatMessage } from "../types";
import { detectImageAspectRatio, resolvePostUrls } from "../utils";
import { Plus, Trash2, Eye, Heart, FileText, Loader2, Check, LayoutGrid, Image as ImageIcon, MessageSquare, Mic, Square, Volume2, Play, Pause, BarChart3, ChevronDown, ChevronUp, Share2, Settings, User, BadgeCheck, Sparkles, AlertCircle, Send, Users, Ban, Search, Clock, ShieldAlert, Radio, HelpCircle } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import VerifiedTick from "./VerifiedTick";
import { playSound } from "../utils/sound";
import { db, handleFirestoreError, OperationType } from "../firebase";
import { collection, onSnapshot, addDoc, doc, updateDoc, deleteDoc } from "firebase/firestore";

interface AdminPanelProps {
  posts: Post[];
  onAddPost: (post: { title: string; category: "video" | "image" | "text" | "voice"; url?: string; embedUrl?: string; aspectRatio?: "16:9" | "9:16"; hashtags?: string[]; isEighteenPlus?: boolean; isHidden?: boolean; premiereTime?: number }) => void;
  onDeletePost: (id: string) => void;
  onDeleteComment: (postId: string, comment: string) => void;
  slides: SlideItem[];
  onAddSlide: (slide: Omit<SlideItem, "id">) => void;
  onDeleteSlide: (id: string) => void;
  adminSettings: AdminSettings;
  onUpdateAdminSettings: (settings: AdminSettings) => Promise<void>;
}

export default function AdminPanel({
  posts,
  onAddPost,
  onDeletePost,
  onDeleteComment,
  slides,
  onAddSlide,
  onDeleteSlide,
  adminSettings,
  onUpdateAdminSettings,
}: AdminPanelProps) {
  const [activeTab, setActiveTab] = useState<"posts" | "dashboard" | "slides" | "settings" | "messages" | "users">("posts");
  
  // Real-time messages & users state for Admin Response system
  const [adminMessages, setAdminMessages] = useState<ChatMessage[]>([]);
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [selectedUserChat, setSelectedUserChat] = useState<UserProfile | null>(null);
  const [adminReplyText, setAdminReplyText] = useState("");
  const adminMessageEndRef = useRef<HTMLDivElement | null>(null);

  // Unban and search states
  const [unbanRequests, setUnbanRequests] = useState<any[]>([]);
  const [userSearchQuery, setUserSearchQuery] = useState("");
  const [unbanSearchQuery, setUnbanSearchQuery] = useState("");

  // Sync unban requests
  useEffect(() => {
    const unsub = onSnapshot(collection(db, "unban_requests"), (snap) => {
      const list: any[] = [];
      snap.forEach((docSnap) => {
        list.push({ id: docSnap.id, ...docSnap.data() });
      });
      // Sort newest first
      list.sort((a, b) => b.createdAt - a.createdAt);
      setUnbanRequests(list);
    }, (error) => {
      console.error("Error fetching unban requests:", error);
    });
    return unsub;
  }, []);

  // Sync users
  useEffect(() => {
    const unsub = onSnapshot(collection(db, "users"), (snap) => {
      const list: UserProfile[] = [];
      snap.forEach((docSnap) => {
        list.push({ uid: docSnap.id, ...docSnap.data() } as UserProfile);
      });
      setAllUsers(list);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, "users");
    });
    return unsub;
  }, []);

  // Sync admin messages (where chatId starts with "admin_")
  useEffect(() => {
    const unsub = onSnapshot(collection(db, "messages"), (snap) => {
      const list: ChatMessage[] = [];
      snap.forEach((docSnap) => {
        const data = docSnap.data();
        if (data.chatId && data.chatId.startsWith("admin_")) {
          list.push({ id: docSnap.id, ...data } as ChatMessage);
        }
      });
      // Sort by createdAt ascending
      list.sort((a, b) => a.createdAt - b.createdAt);
      setAdminMessages(list);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, "messages");
    });
    return unsub;
  }, []);

  // Scroll to bottom when selected chat changes
  useEffect(() => {
    adminMessageEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [adminMessages, selectedUserChat]);

  // Periodic state refresh for real-time ban countdown timers
  const [secondsTick, setSecondsTick] = useState(0);
  useEffect(() => {
    const interval = setInterval(() => {
      setSecondsTick(t => t + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const getBanStatus = (user: UserProfile) => {
    if (!user.isBanned) return { active: true, label: "Active", secondsLeft: 0 };
    const bannedAt = user.bannedAt || 0;
    const elapsed = Date.now() - bannedAt;
    // Dynamic ban duration in milliseconds, defaults to 1 day (24 * 60 * 60 * 1000)
    const duration = user.banDuration !== undefined ? user.banDuration : (24 * 60 * 60 * 1000);
    
    if (elapsed >= duration) {
      return { active: true, label: "Auto-Expired (Unlocked)", secondsLeft: 0 };
    }
    const secondsLeft = Math.ceil((duration - elapsed) / 1000);
    const days = Math.floor(secondsLeft / (24 * 3600));
    const hours = Math.floor((secondsLeft % (24 * 3600)) / 3600);
    const minutes = Math.floor((secondsLeft % 3600) / 60);
    const seconds = secondsLeft % 60;
    
    let timeLabel = "";
    if (days > 0) timeLabel += `${days}d `;
    if (hours > 0 || days > 0) timeLabel += `${hours}h `;
    timeLabel += `${minutes}m ${seconds}s left`;
    
    return { active: false, label: `Banned (${timeLabel})`, secondsLeft };
  };

  const handleBlockUser = async (uid: string, durationMs: number) => {
    playSound("click");
    try {
      const userRef = doc(db, "users", uid);
      await updateDoc(userRef, {
        isBanned: true,
        bannedAt: Date.now(),
        banDuration: durationMs
      });
      setUserToBlock(null);
    } catch (err) {
      console.error("Error blocking user:", err);
    }
  };

  const handleUnblockUser = async (uid: string) => {
    playSound("click");
    try {
      const userRef = doc(db, "users", uid);
      await updateDoc(userRef, {
        isBanned: false,
        bannedAt: null
      });
    } catch (err) {
      console.error("Error unblocking user:", err);
    }
  };

  const handleResolveRequest = async (requestId: string, email: string) => {
    playSound("success");
    try {
      const targetUser = allUsers.find(u => u.email.trim().toLowerCase() === email.trim().toLowerCase());
      if (targetUser) {
        const userRef = doc(db, "users", targetUser.uid);
        await updateDoc(userRef, {
          isBanned: false,
          bannedAt: null
        });
      }
      const requestRef = doc(db, "unban_requests", requestId);
      await deleteDoc(requestRef);
    } catch (err) {
      console.error("Error resolving unban request:", err);
    }
  };

  // User Block States
  const [userToBlock, setUserToBlock] = useState<UserProfile | null>(null);
  const [customBanMinutes, setCustomBanMinutes] = useState<string>("1440"); // Default: 1 day (1440 minutes)

  const [expandedComments, setExpandedComments] = useState<Record<string, boolean>>({});

  // Dynamic Settings States
  const [settingsName, setSettingsName] = useState(adminSettings.adminName);
  const [settingsPhotoUrl, setSettingsPhotoUrl] = useState(adminSettings.adminPhotoUrl);
  const [settingsTickStyle, setSettingsTickStyle] = useState(adminSettings.tickStyle);
  const [settingsAppName, setSettingsAppName] = useState(adminSettings.appName || "Social xx");
  const [settingsAppFont, setSettingsAppFont] = useState(adminSettings.appFont || "sans");
  const [settingsAppStyle, setSettingsAppStyle] = useState(adminSettings.appStyle || "cyber");
  const [settingsAppLogo, setSettingsAppLogo] = useState(adminSettings.appLogo || "Sparkles");
  const [settingsAppLogoUrl, setSettingsAppLogoUrl] = useState(adminSettings.appLogoUrl || "");

  // Feature block state selection
  const [selectedFeatureToBlock, setSelectedFeatureToBlock] = useState<string>("like_post");
  const [blockDurationType, setBlockDurationType] = useState<string>("1_hour");

  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsSuccess, setSettingsSuccess] = useState<string | null>(null);
  const [settingsError, setSettingsError] = useState<string | null>(null);

  React.useEffect(() => {
    setSettingsName(adminSettings.adminName);
    setSettingsPhotoUrl(adminSettings.adminPhotoUrl);
    setSettingsTickStyle(adminSettings.tickStyle);
    setSettingsAppName(adminSettings.appName || "Social xx");
    setSettingsAppFont(adminSettings.appFont || "sans");
    setSettingsAppStyle(adminSettings.appStyle || "cyber");
    setSettingsAppLogo(adminSettings.appLogo || "Sparkles");
    setSettingsAppLogoUrl(adminSettings.appLogoUrl || "");
  }, [adminSettings]);

  // Post Form State
  const [postTitle, setPostTitle] = useState("");
  const [postUrl, setPostUrl] = useState("");
  const [postCategory, setPostCategory] = useState<"video" | "image" | "text" | "voice">("video");

  // Voice Recorder States
  const [voiceInputType, setVoiceInputType] = useState<"record" | "url">("record");
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [recordingDuration, setRecordingDuration] = useState(0);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const mediaRecorderRef = React.useRef<MediaRecorder | null>(null);
  const audioChunksRef = React.useRef<Blob[]>([]);
  const recordingIntervalRef = React.useRef<any>(null);

  React.useEffect(() => {
    return () => {
      if (recordingIntervalRef.current) {
        clearInterval(recordingIntervalRef.current);
      }
    };
  }, []);

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunksRef.current = [];
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = () => {
        if (audioChunksRef.current.length > 0) {
          const audioBlob = new Blob(audioChunksRef.current, { type: "audio/webm" });
          setAudioBlob(audioBlob);
          
          const reader = new FileReader();
          reader.readAsDataURL(audioBlob);
          reader.onloadend = () => {
            const base64data = reader.result as string;
            setPostUrl(base64data);
            setAudioUrl(base64data);
          };
        }

        stream.getTracks().forEach((track) => track.stop());
      };

      mediaRecorder.start();
      setIsRecording(true);
      setIsPaused(false);
      setRecordingDuration(0);

      recordingIntervalRef.current = setInterval(() => {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
          setRecordingDuration((prev) => prev + 1);
        }
      }, 1000);
    } catch (err) {
      console.error("Failed to start recording:", err);
      setAddPostError("Microphone permission denied or not supported.");
    }
  };

  const pauseRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
      mediaRecorderRef.current.pause();
      setIsPaused(true);
    }
  };

  const resumeRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === "paused") {
      mediaRecorderRef.current.resume();
      setIsPaused(false);
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && (isRecording || isPaused)) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      setIsPaused(false);
      if (recordingIntervalRef.current) {
        clearInterval(recordingIntervalRef.current);
      }
    }
  };

  const resetRecording = () => {
    if (mediaRecorderRef.current) {
      try {
        audioChunksRef.current = [];
        mediaRecorderRef.current.stop();
      } catch (e) {}
    }
    setAudioBlob(null);
    setAudioUrl(null);
    setPostUrl("");
    setRecordingDuration(0);
    setIsRecording(false);
    setIsPaused(false);
    if (recordingIntervalRef.current) {
      clearInterval(recordingIntervalRef.current);
    }
  };
  const [postRatio, setPostRatio] = useState<"16:9" | "9:16" | "auto">("auto");
  const [postHashtags, setPostHashtags] = useState("");
  const [isDetecting, setIsDetecting] = useState(false);
  const [detectionMessage, setDetectionMessage] = useState("");
  const [addPostError, setAddPostError] = useState("");
  const [addPostSuccess, setAddPostSuccess] = useState(false);
  const [postIsEighteenPlus, setPostIsEighteenPlus] = useState(false);
  
  // Post Premiere Schedule states
  const [isPremiere, setIsPremiere] = useState(false);
  const [premiereDateTime, setPremiereDateTime] = useState("");

  // Slide Form State
  const [slideTitle, setSlideTitle] = useState("");
  const [slideUrl, setSlideUrl] = useState("");
  const [addSlideError, setAddSlideError] = useState("");
  const [addSlideSuccess, setAddSlideSuccess] = useState(false);

  // Custom Inline Delete Confirmation States
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [deleteSlideConfirmId, setDeleteSlideConfirmId] = useState<string | null>(null);

  // Handle post submit
  const handlePostSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddPostError("");
    setAddPostSuccess(false);
    setDetectionMessage("");

    if (!postTitle.trim()) {
      setAddPostError(postCategory === "text" ? "Please enter status text content." : "Please provide a title.");
      return;
    }

    if (postCategory !== "text" && !postUrl.trim()) {
      setAddPostError(postCategory === "voice" ? "Please record a voice message or provide a voice URL link." : "Please provide an image or video URL link.");
      return;
    }

    // Parse hashtags cleanly (splits by comma or spaces, strips leading # symbols, lowercases them)
    const hashtagsArray = postHashtags
      .split(/[\s,]+/)
      .map((tag) => tag.trim().replace(/^#/, "").toLowerCase())
      .filter((tag) => tag.length > 0);

    setIsDetecting(true);
    try {
      const resolvedPremiereTime = isPremiere && premiereDateTime ? new Date(premiereDateTime).getTime() : undefined;

      if (postCategory === "text") {
        onAddPost({
          title: postTitle.trim(),
          category: "text",
          hashtags: hashtagsArray,
          isEighteenPlus: postIsEighteenPlus,
          isHidden: false,
          premiereTime: resolvedPremiereTime,
        });
      } else {
        const { embedUrl } = resolvePostUrls(postUrl.trim(), postCategory);

        // Detect aspect ratio
        let resolvedRatio: "16:9" | "9:16" = "16:9";
        if (postCategory !== "voice") {
          if (postRatio === "auto") {
            setDetectionMessage("Analyzing image/thumbnail aspect ratio...");
            resolvedRatio = await detectImageAspectRatio(postUrl.trim(), postCategory);
            setDetectionMessage(`Detected Ratio: ${resolvedRatio}!`);
          } else {
            resolvedRatio = postRatio;
          }
        }

        onAddPost({
          title: postTitle.trim(),
          url: postUrl.trim(),
          embedUrl,
          category: postCategory,
          aspectRatio: resolvedRatio,
          hashtags: hashtagsArray,
          isEighteenPlus: postIsEighteenPlus,
          isHidden: false,
          premiereTime: resolvedPremiereTime,
        });
      }

      setAddPostSuccess(true);
      setPostTitle("");
      setPostUrl("");
      setPostHashtags("");
      setPostRatio("auto");
      setPostIsEighteenPlus(false);
      setIsPremiere(false);
      setPremiereDateTime("");
      resetRecording();
      
      setTimeout(() => {
        setAddPostSuccess(false);
        setDetectionMessage("");
      }, 3000);
    } catch (err: any) {
      setAddPostError("Error adding post. Please verify the URL link.");
    } finally {
      setIsDetecting(false);
    }
  };

  // Handle slideshow slide submit
  const handleSlideSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAddSlideError("");
    setAddSlideSuccess(false);

    if (!slideTitle.trim()) {
      setAddSlideError("Please provide a slide heading/title.");
      return;
    }
    if (!slideUrl.trim()) {
      setAddSlideError("Please provide a valid image URL.");
      return;
    }

    // Automatically resolve Google Drive URLs or other raw media URLs
    const resolved = resolvePostUrls(slideUrl.trim(), "image");
    const finalUrl = resolved.embedUrl || slideUrl.trim();

    onAddSlide({
      title: slideTitle.trim(),
      url: finalUrl,
    });

    setAddSlideSuccess(true);
    setSlideTitle("");
    setSlideUrl("");

    setTimeout(() => {
      setAddSlideSuccess(false);
    }, 2000);
  };

  return (
    <div className="w-full text-slate-900 dark:text-slate-100">
      <div className="max-w-7xl mx-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-xl">
        
        {/* Panel Header */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between border-b border-slate-100 dark:border-slate-800 pb-6 mb-6 gap-5">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
            {/* Elegant Profile Header Card */}
            <div className="flex items-center gap-3 bg-slate-50 dark:bg-slate-950 p-2.5 rounded-2xl border border-slate-150 dark:border-slate-800/40 shadow-xs shrink-0 self-start sm:self-auto">
              <div className="w-11 h-11 rounded-xl overflow-hidden border border-indigo-100 dark:border-indigo-900/30 shadow-xs shrink-0 bg-slate-100 flex items-center justify-center">
                <img src={adminSettings.adminPhotoUrl} className="w-full h-full object-cover" alt={adminSettings.adminName} referrerPolicy="no-referrer" onError={(e) => { (e.target as HTMLImageElement).src = "/src/assets/images/admin_profile_1782843481496.jpg" }} />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="font-display font-black text-xs text-slate-800 dark:text-slate-200 uppercase tracking-wide">{adminSettings.adminName}</span>
                  
                  {/* Dynamic Verified Tick Style */}
                  <VerifiedTick styleName={adminSettings.tickStyle} />
                </div>
                <p className="text-[9px] font-mono text-indigo-500 font-bold uppercase tracking-wider">Owner & Curator</p>
              </div>
            </div>

            <div>
              <h2 className="font-display font-extrabold text-2xl tracking-tight text-indigo-600 dark:text-indigo-400">
                Social xx Admin Control Center
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Add and manage publications or design and control your slideshow banners.
              </p>
            </div>
          </div>

          {/* Admin Navigation Tabs */}
          <div className="flex flex-wrap bg-slate-100 dark:bg-slate-950 p-1 rounded-xl self-start md:self-auto shrink-0 border border-slate-200 dark:border-slate-800/40 gap-1 sm:gap-0">
            <button
              id="admin-tab-posts"
              onClick={() => {
                playSound("click");
                setActiveTab("posts");
              }}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold tracking-wide transition-all cursor-pointer ${
                activeTab === "posts"
                  ? "bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-sm"
                  : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              Upload & Publish
            </button>
            <button
              id="admin-tab-dashboard"
              onClick={() => {
                playSound("click");
                setActiveTab("dashboard");
              }}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold tracking-wide transition-all cursor-pointer ${
                activeTab === "dashboard"
                  ? "bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-sm"
                  : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              Publications Dashboard ({posts.length})
            </button>
            <button
              id="admin-tab-slides"
              onClick={() => {
                playSound("click");
                setActiveTab("slides");
              }}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold tracking-wide transition-all cursor-pointer ${
                activeTab === "slides"
                  ? "bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-sm"
                  : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              Manage Slideshow ({slides.length})
            </button>
            <button
              id="admin-tab-messages"
              onClick={() => {
                playSound("click");
                setActiveTab("messages");
              }}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold tracking-wide transition-all cursor-pointer ${
                activeTab === "messages"
                  ? "bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-sm"
                  : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              User Chats
            </button>
            <button
              id="admin-tab-settings"
              onClick={() => {
                playSound("click");
                setActiveTab("settings");
              }}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold tracking-wide transition-all cursor-pointer ${
                activeTab === "settings"
                  ? "bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-sm"
                  : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
            >
              <Settings className="w-3.5 h-3.5" />
              Profile Settings
            </button>
            <button
              id="admin-tab-users"
              onClick={() => {
                playSound("click");
                setActiveTab("users");
              }}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold tracking-wide transition-all cursor-pointer ${
                activeTab === "users"
                  ? "bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-sm"
                  : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              Users & Support ({allUsers.length})
            </button>
          </div>
        </div>

        {/* Tab 1: Posts Management */}
        <AnimatePresence mode="wait">
          {activeTab === "posts" && (
            <motion.div
              key="posts-tab"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-8"
            >
              {/* Form Side */}
              <div className="lg:col-span-5 space-y-6">
                <div className="p-5 bg-slate-50/50 dark:bg-slate-950/30 rounded-2xl border border-slate-100 dark:border-slate-800/50">
                  <h3 className="font-display font-bold text-lg mb-4 flex items-center gap-2">
                    <Plus className="w-5 h-5 text-indigo-500" /> Upload New Post
                  </h3>

                  <form onSubmit={handlePostSubmit} className="space-y-4">
                    {/* Category Selector */}
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                        Category / Format
                      </label>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        <button
                          id="btn-category-video"
                          type="button"
                          onClick={() => setPostCategory("video")}
                          className={`py-2 px-1 rounded-xl border text-[11px] font-bold tracking-wide uppercase transition-all cursor-pointer ${
                            postCategory === "video"
                              ? "bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 border-indigo-200 dark:border-indigo-900/50"
                              : "border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 bg-transparent hover:bg-slate-100 dark:hover:bg-slate-800"
                          }`}
                        >
                          Video
                        </button>
                        <button
                          id="btn-category-image"
                          type="button"
                          onClick={() => setPostCategory("image")}
                          className={`py-2 px-1 rounded-xl border text-[11px] font-bold tracking-wide uppercase transition-all cursor-pointer ${
                            postCategory === "image"
                              ? "bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 border-indigo-200 dark:border-indigo-900/50"
                              : "border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 bg-transparent hover:bg-slate-100 dark:hover:bg-slate-800"
                          }`}
                        >
                          Image
                        </button>
                        <button
                          id="btn-category-text"
                          type="button"
                          onClick={() => setPostCategory("text")}
                          className={`py-2 px-1 rounded-xl border text-[11px] font-bold tracking-wide uppercase transition-all cursor-pointer ${
                            postCategory === "text"
                              ? "bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 border-indigo-200 dark:border-indigo-900/50"
                              : "border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 bg-transparent hover:bg-slate-100 dark:hover:bg-slate-800"
                          }`}
                        >
                          Text Post
                        </button>
                        <button
                          id="btn-category-voice"
                          type="button"
                          onClick={() => {
                            setPostCategory("voice");
                            resetRecording();
                          }}
                          className={`py-2 px-1 rounded-xl border text-[11px] font-bold tracking-wide uppercase transition-all cursor-pointer ${
                            postCategory === "voice"
                              ? "bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 border-indigo-200 dark:border-indigo-900/50"
                              : "border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 bg-transparent hover:bg-slate-100 dark:hover:bg-slate-800"
                          }`}
                        >
                          Voice Msg
                        </button>
                      </div>
                    </div>

                    {/* Post Title or Status text message */}
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                        {postCategory === "text" ? "Text Message / Post Content" : "Post Title"}
                      </label>
                      {postCategory === "text" ? (
                        <textarea
                          id="admin-post-title-text"
                          rows={4}
                          placeholder="Write status update here... Shows verified author 'huryra' with blue tick."
                          value={postTitle}
                          onChange={(e) => setPostTitle(e.target.value)}
                          className="w-full px-4.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 text-sm transition-all resize-none"
                        />
                      ) : (
                        <input
                          id="admin-post-title"
                          type="text"
                          placeholder={postCategory === "voice" ? "e.g. My Weekly Podcast / Voice Note" : "e.g. Beautiful Relaxing Rain Forest"}
                          value={postTitle}
                          onChange={(e) => setPostTitle(e.target.value)}
                          className="w-full px-4.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 text-sm transition-all"
                        />
                      )}
                    </div>

                    {postCategory !== "text" && (
                      <>
                        {postCategory === "voice" ? (
                          <div className="space-y-4">
                            <div>
                              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                                Voice Input Method
                              </label>
                              <div className="grid grid-cols-2 gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setVoiceInputType("record");
                                    setPostUrl("");
                                    setAudioUrl(null);
                                  }}
                                  className={`py-1.5 rounded-lg border text-xs font-bold tracking-wide transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                                    voiceInputType === "record"
                                      ? "bg-indigo-600 border-indigo-600 text-white font-extrabold shadow-sm"
                                      : "border-slate-200 dark:border-slate-800 text-slate-500 bg-transparent hover:bg-slate-100 dark:hover:bg-slate-800"
                                  }`}
                                >
                                  <Mic className="w-3.5 h-3.5" />
                                  Record Live
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setVoiceInputType("url");
                                    setPostUrl("");
                                    setAudioUrl(null);
                                  }}
                                  className={`py-1.5 rounded-lg border text-xs font-bold tracking-wide transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                                    voiceInputType === "url"
                                      ? "bg-indigo-600 border-indigo-600 text-white font-extrabold shadow-sm"
                                      : "border-slate-200 dark:border-slate-800 text-slate-500 bg-transparent hover:bg-slate-100 dark:hover:bg-slate-800"
                                  }`}
                                >
                                  <Volume2 className="w-3.5 h-3.5" />
                                  Enter Voice URL
                                </button>
                              </div>
                            </div>

                            {voiceInputType === "record" ? (
                              <div className="p-4 bg-white dark:bg-slate-900 border border-slate-150 dark:border-slate-800 rounded-2xl flex flex-col items-center justify-center space-y-3.5 relative overflow-hidden">
                                {(isRecording || isPaused) && (
                                  <span className="absolute top-2.5 right-3 flex h-2 w-2">
                                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                                    <span className="relative inline-flex rounded-full h-2 w-2 bg-red-500"></span>
                                  </span>
                                )}

                                <div className="text-center">
                                  {isRecording ? (
                                    <p className="text-xs font-bold text-red-500 tracking-wide animate-pulse uppercase">Recording Live Audio...</p>
                                  ) : isPaused ? (
                                    <p className="text-xs font-bold text-amber-500 tracking-wide uppercase">Recording Paused</p>
                                  ) : audioUrl ? (
                                    <p className="text-xs font-bold text-emerald-500 tracking-wide uppercase">Voice message recorded!</p>
                                  ) : (
                                    <p className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase">Ready to record voice post</p>
                                  )}

                                  <div className="text-2xl font-mono font-extrabold text-slate-800 dark:text-slate-100 mt-1">
                                    {Math.floor(recordingDuration / 60).toString().padStart(2, "0")}:
                                    {(recordingDuration % 60).toString().padStart(2, "0")}
                                  </div>
                                </div>

                                <div className="flex items-center gap-3">
                                  {!isRecording && !isPaused && !audioUrl ? (
                                    <button
                                      type="button"
                                      onClick={startRecording}
                                      className="w-12 h-12 rounded-full bg-red-500 hover:bg-red-400 text-white flex items-center justify-center shadow-lg hover:shadow-red-500/20 cursor-pointer transition-all hover:scale-105 active:scale-95 animate-bounce"
                                      title="Start Recording"
                                    >
                                      <Mic className="w-5 h-5 fill-current" />
                                    </button>
                                  ) : (isRecording || isPaused) ? (
                                    <div className="flex items-center gap-2.5">
                                      {/* Pause / Resume */}
                                      {!isPaused ? (
                                        <button
                                          type="button"
                                          onClick={pauseRecording}
                                          className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold tracking-wide rounded-xl transition-all cursor-pointer border border-slate-250 dark:border-slate-700 flex items-center gap-1.5 shadow-sm"
                                          title="Pause"
                                        >
                                          <Pause className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                                          Pause
                                        </button>
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={resumeRecording}
                                          className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold tracking-wide rounded-xl transition-all cursor-pointer flex items-center gap-1.5 shadow-md shadow-indigo-500/10"
                                          title="Resume"
                                        >
                                          <Mic className="w-3.5 h-3.5 text-white animate-pulse" />
                                          Resume
                                        </button>
                                      )}

                                      {/* Done / Complete */}
                                      <button
                                        type="button"
                                        onClick={stopRecording}
                                        className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold tracking-wide rounded-xl transition-all cursor-pointer flex items-center gap-1.5 shadow-md shadow-emerald-600/10"
                                        title="Finish Recording"
                                      >
                                        <Check className="w-3.5 h-3.5 text-white" />
                                        Done
                                      </button>

                                      {/* Re-record / Cancel */}
                                      <button
                                        type="button"
                                        onClick={resetRecording}
                                        className="px-3.5 py-1.5 bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 text-xs font-bold tracking-wide rounded-xl transition-colors cursor-pointer border border-rose-500/20"
                                        title="Re-record / Clear"
                                      >
                                        Re-record
                                      </button>
                                    </div>
                                  ) : (
                                    <div className="flex items-center gap-2">
                                      <button
                                        type="button"
                                        onClick={resetRecording}
                                        className="px-3.5 py-1.5 bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 text-xs font-bold tracking-wide rounded-xl transition-colors cursor-pointer border border-rose-500/20"
                                      >
                                        Re-record
                                      </button>
                                    </div>
                                  )}
                                </div>

                                {audioUrl && (
                                  <div className="w-full pt-1.5">
                                    <audio src={audioUrl} controls className="w-full h-8 rounded-lg" />
                                  </div>
                                )}
                              </div>
                            ) : (
                              <div>
                                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                                  Voice URL (Google Drive share link or direct audio file)
                                </label>
                                <input
                                  type="text"
                                  placeholder="Paste voice URL here..."
                                  value={postUrl}
                                  onChange={(e) => {
                                    setPostUrl(e.target.value);
                                    setAudioUrl(e.target.value);
                                  }}
                                  className="w-full px-4.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 text-sm transition-all font-mono text-xs"
                                />
                                <span className="block text-[10px] text-slate-400 dark:text-slate-500 mt-1 leading-normal">
                                  Tip: Paste shareable Google Drive link of your recorded MP3/WAV/WebM voice message.
                                </span>
                              </div>
                            )}
                          </div>
                        ) : (
                          /* Standard URL link */
                          <div>
                            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                              URL / Link (Google Drive, YouTube, direct MP4/JPG)
                            </label>
                            <input
                              id="admin-post-url"
                              type="text"
                              placeholder="Paste URL link here..."
                              value={postUrl}
                              onChange={(e) => setPostUrl(e.target.value)}
                              className="w-full px-4.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 text-sm transition-all font-mono text-xs"
                            />
                            <span className="block text-[10px] text-slate-400 dark:text-slate-500 mt-1 leading-normal">
                              Tip: Paste shareable Google Drive links, and our engine will resolve them natively.
                            </span>
                          </div>
                        )}

                        {/* Aspect Ratio Selector */}
                        {postCategory !== "voice" && (
                          <div>
                            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                              Aspect Ratio Settings
                            </label>
                            <div className="grid grid-cols-3 gap-2">
                              <button
                                id="ratio-btn-auto"
                                type="button"
                                onClick={() => setPostRatio("auto")}
                                className={`py-2 px-1 rounded-xl border text-[10px] font-bold tracking-wider uppercase transition-all cursor-pointer ${
                                  postRatio === "auto"
                                    ? "bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 border-indigo-200 dark:border-indigo-900/50"
                                    : "border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 bg-transparent hover:bg-slate-100 dark:hover:bg-slate-800"
                                }`}
                              >
                                Auto-Detect
                              </button>
                              <button
                                id="ratio-btn-16-9"
                                type="button"
                                onClick={() => setPostRatio("16:9")}
                                className={`py-2 px-1 rounded-xl border text-[10px] font-bold tracking-wider uppercase transition-all cursor-pointer ${
                                  postRatio === "16:9"
                                    ? "bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 border-indigo-200 dark:border-indigo-900/50"
                                    : "border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 bg-transparent hover:bg-slate-100 dark:hover:bg-slate-800"
                                }`}
                              >
                                16:9
                              </button>
                              <button
                                id="ratio-btn-9-16"
                                type="button"
                                onClick={() => setPostRatio("9:16")}
                                className={`py-2 px-1 rounded-xl border text-[10px] font-bold tracking-wider uppercase transition-all cursor-pointer ${
                                  postRatio === "9:16"
                                    ? "bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 border-indigo-200 dark:border-indigo-900/50"
                                    : "border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 bg-transparent hover:bg-slate-100 dark:hover:bg-slate-800"
                                }`}
                              >
                                9:16
                              </button>
                            </div>
                          </div>
                        )}
                      </>
                    )}

                    {/* Hashtags input field */}
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                        Hashtags (Optional)
                      </label>
                      <input
                        id="admin-post-hashtags"
                        type="text"
                        placeholder="e.g. cinematic, nature, huryra, aesthetic"
                        value={postHashtags}
                        onChange={(e) => setPostHashtags(e.target.value)}
                        className="w-full px-4.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 text-sm transition-all"
                      />
                      <span className="block text-[10px] text-slate-400 dark:text-slate-500 mt-1 leading-normal">
                        Separate multiple hashtags with commas or spaces. They will be clickable inside cards for fast discovery!
                      </span>
                    </div>

                    {/* Age Rating Toggle Section */}
                    <div className="p-4 rounded-xl border border-rose-500/15 bg-rose-500/5 dark:bg-rose-950/10 space-y-2">
                      <div className="flex items-center justify-between">
                        <div>
                          <label className="block text-xs font-bold uppercase tracking-wider text-rose-500">
                            Age Curation Category
                          </label>
                          <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5 leading-normal">
                            Restricted publications will only appear inside the secure locked 18+ section.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            playSound("click");
                            setPostIsEighteenPlus(!postIsEighteenPlus);
                          }}
                          className={`w-10 h-6 rounded-full p-1 transition-colors duration-200 focus:outline-none shrink-0 ${
                            postIsEighteenPlus ? "bg-rose-600" : "bg-slate-200 dark:bg-slate-800"
                          }`}
                        >
                          <div className={`w-4 h-4 rounded-full bg-white shadow-xs transform duration-200 ${
                            postIsEighteenPlus ? "translate-x-4" : "translate-x-0"
                          }`} />
                        </button>
                      </div>
                      <div className="flex items-center gap-1.5 text-[10.5px] font-bold text-slate-700 dark:text-slate-300">
                        <span>Selected Target Feed:</span>
                        <span className={`px-2 py-0.5 rounded-md text-[10px] uppercase tracking-wide border ${
                          postIsEighteenPlus 
                            ? "bg-rose-500/15 text-rose-500 border-rose-500/20" 
                            : "bg-slate-100 dark:bg-slate-900 text-slate-500 border-slate-200 dark:border-slate-800"
                        }`}>
                          {postIsEighteenPlus ? "18+ Restricted" : "General Audience (Normal)"}
                        </span>
                      </div>
                    </div>

                    {/* Post Premiere Schedule Section */}
                    <div className="p-4 rounded-xl border border-indigo-500/15 bg-indigo-500/5 dark:bg-indigo-950/10 space-y-3">
                      <div className="flex items-center justify-between">
                        <div>
                          <label className="block text-xs font-bold uppercase tracking-wider text-indigo-500 flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 animate-pulse" />
                            Premiere Post Scheduler
                          </label>
                          <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5 leading-normal">
                            Enable to schedule this post. It will unlock and play only at the selected date & time, showing a live countdown until then.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            playSound("click");
                            setIsPremiere(!isPremiere);
                          }}
                          className={`w-10 h-6 rounded-full p-1 transition-colors duration-200 focus:outline-none shrink-0 ${
                            isPremiere ? "bg-indigo-600" : "bg-slate-200 dark:bg-slate-800"
                          }`}
                        >
                          <div className={`w-4 h-4 rounded-full bg-white shadow-xs transform duration-200 ${
                            isPremiere ? "translate-x-4" : "translate-x-0"
                          }`} />
                        </button>
                      </div>

                      {isPremiere && (
                        <div className="pt-2 animate-fadeIn">
                          <label className="block text-[10px] font-extrabold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
                            Select Premiere Date & Time
                          </label>
                          <input
                            type="datetime-local"
                            required={isPremiere}
                            value={premiereDateTime}
                            onChange={(e) => setPremiereDateTime(e.target.value)}
                            className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-slate-100 font-medium focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                          />
                          <p className="text-[9px] text-indigo-500 dark:text-indigo-400 font-bold mt-1.5 flex items-center gap-1">
                            <span>🕒 Premiere will go live on:</span>
                            <span>{premiereDateTime ? new Date(premiereDateTime).toLocaleString() : "Please select a date"}</span>
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Progress States */}
                    {isDetecting && (
                      <div className="flex items-center gap-2 text-xs text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/30 p-3 rounded-xl border border-indigo-100 dark:border-indigo-950/50">
                        <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                        <span className="font-medium animate-pulse">{detectionMessage || "Processing..."}</span>
                      </div>
                    )}

                    {!isDetecting && detectionMessage && (
                      <div className="flex items-center gap-2 text-xs text-green-600 dark:text-green-400 bg-green-50 dark:bg-green-950/30 p-3 rounded-xl border border-green-100 dark:border-green-950/50">
                        <Check className="w-4 h-4 shrink-0" />
                        <span className="font-medium">{detectionMessage}</span>
                      </div>
                    )}

                    {addPostError && (
                      <div className="text-xs font-semibold text-red-600 bg-red-50 dark:bg-red-950/20 p-3 rounded-xl border border-red-100 dark:border-red-900/30">
                        {addPostError}
                      </div>
                    )}

                    {addPostSuccess && (
                      <div className="text-xs font-semibold text-green-600 bg-green-50 dark:bg-green-950/20 p-3 rounded-xl border border-green-100 dark:border-green-900/30">
                        Post created successfully and published in real-time!
                      </div>
                    )}

                    <button
                      id="publish-post-btn"
                      type="submit"
                      disabled={isDetecting}
                      className="w-full py-3 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-bold tracking-wider text-xs uppercase shadow-lg shadow-indigo-600/15 cursor-pointer disabled:opacity-50 transition-all flex items-center justify-center gap-2"
                    >
                      {isDetecting ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          Publishing...
                        </>
                      ) : (
                        <>
                          <Plus className="w-4 h-4" />
                          Publish Post
                        </>
                      )}
                    </button>
                  </form>
                </div>
              </div>

              {/* List View Side */}
              <div className="lg:col-span-7">
                <h3 className="font-display font-bold text-lg mb-4">Active Publications Feed</h3>

                {posts.length === 0 ? (
                  <div className="text-center py-12 border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl bg-slate-50/50 dark:bg-slate-950/10">
                    <p className="text-slate-400 font-medium">No posts available. Publish one from the left!</p>
                  </div>
                ) : (
                  <div className="space-y-3.5 max-h-[580px] overflow-y-auto pr-2">
                    {posts.map((post, idx) => (
                      <div
                        key={post.id}
                        className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950/40 border border-slate-150 dark:border-slate-800/60 hover:border-slate-250 hover:shadow-xs transition-all gap-4"
                      >
                        <div className="flex items-center gap-4 min-w-0">
                          <span className="font-mono text-xs font-bold text-indigo-500/70 bg-indigo-50 dark:bg-indigo-950/50 w-6 h-6 rounded-full flex items-center justify-center shrink-0">
                            {idx + 1}
                          </span>

                          <div className="w-16 h-10 rounded-lg overflow-hidden bg-slate-900 dark:bg-slate-950 shrink-0 relative flex items-center justify-center border border-slate-200 dark:border-slate-800">
                            {post.category === "image" ? (
                              post.embedUrl ? <img src={post.embedUrl} className="w-full h-full object-cover" alt="" /> : null
                            ) : post.category === "video" ? (
                              <div className="text-indigo-400 font-bold text-[8px] tracking-widest uppercase font-mono">
                                Video
                              </div>
                            ) : (
                              <div className="text-amber-400 font-bold text-[8px] tracking-widest uppercase font-mono">
                                Text
                              </div>
                            )}
                            {post.aspectRatio && (
                              <span className="absolute bottom-0 right-0 text-[6px] font-bold px-1 py-0.5 bg-slate-950/80 text-slate-300 rounded-tl-md">
                                {post.aspectRatio}
                              </span>
                            )}
                          </div>

                          <div className="min-w-0">
                            <h4 className="font-semibold text-xs text-slate-800 dark:text-slate-200 truncate pr-2 max-w-[280px] flex items-center gap-1.5">
                              {post.isEighteenPlus && (
                                <span className="px-1.5 py-0.5 bg-rose-500 text-white rounded text-[8px] font-black tracking-tighter uppercase leading-none shrink-0 animate-pulse">
                                  18+
                                </span>
                              )}
                              <span className="truncate">{post.category === "text" ? `huryra: "${post.title}"` : post.title}</span>
                            </h4>
                            <div className="flex items-center gap-3 text-[10px] text-slate-400 dark:text-slate-500 font-mono mt-1">
                              <span className="flex items-center gap-0.5">
                                <Eye className="w-3 h-3 text-sky-400" /> {post.views}
                              </span>
                              <span className="flex items-center gap-0.5">
                                <Heart className="w-3 h-3 text-rose-400" /> {post.likes}
                              </span>
                              <span>Comments: {post.comments?.length || 0}</span>
                            </div>
                            {post.hashtags && post.hashtags.length > 0 && (
                              <div className="flex flex-wrap gap-1 mt-1.5">
                                {post.hashtags.map((tag, tIdx) => (
                                  <span key={tIdx} className="text-[8px] font-bold px-1.5 py-0.5 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-500 rounded-md">
                                    #{tag}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>

                        {deleteConfirmId === post.id ? (
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              id={`admin-confirm-delete-post-${post.id}`}
                              onClick={() => {
                                onDeletePost(post.id);
                                setDeleteConfirmId(null);
                              }}
                              className="px-2.5 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all cursor-pointer shadow-sm shrink-0"
                            >
                              Confirm
                            </button>
                            <button
                              id={`admin-cancel-delete-post-${post.id}`}
                              onClick={() => setDeleteConfirmId(null)}
                              className="p-1.5 text-xs font-semibold text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            id={`admin-delete-post-${post.id}`}
                            onClick={() => setDeleteConfirmId(post.id)}
                            className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/20 rounded-xl transition-all cursor-pointer"
                          >
                            <Trash2 className="w-4.5 h-4.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {/* Tab: Publications & Comments Moderation Dashboard */}
          {activeTab === "dashboard" && (
            <motion.div
              key="dashboard-tab"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-6"
            >
              {/* Premium Analytics Stats Bento Grid */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="p-4 bg-indigo-500/5 dark:bg-indigo-500/10 border border-indigo-500/10 dark:border-indigo-500/20 rounded-2xl">
                  <span className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider block">Publications</span>
                  <span className="text-xl font-mono font-black text-slate-800 dark:text-slate-100 mt-1 block">
                    {posts.length}
                  </span>
                </div>
                <div className="p-4 bg-blue-500/5 dark:bg-blue-500/10 border border-blue-500/10 dark:border-blue-500/20 rounded-2xl">
                  <span className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider block">Total Traffic</span>
                  <span className="text-xl font-mono font-black text-slate-800 dark:text-slate-100 mt-1 block">
                    {posts.reduce((sum, p) => sum + p.views, 0).toLocaleString()}
                  </span>
                </div>
                <div className="p-4 bg-rose-500/5 dark:bg-rose-500/10 border border-rose-500/10 dark:border-rose-500/20 rounded-2xl">
                  <span className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider block">Total Likes</span>
                  <span className="text-xl font-mono font-black text-slate-800 dark:text-slate-100 mt-1 block">
                    {posts.reduce((sum, p) => sum + p.likes, 0).toLocaleString()}
                  </span>
                </div>
                <div className="p-4 bg-emerald-500/5 dark:bg-emerald-500/10 border border-emerald-500/10 dark:border-emerald-500/20 rounded-2xl">
                  <span className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider block">Total Shares</span>
                  <span className="text-xl font-mono font-black text-slate-800 dark:text-slate-100 mt-1 block">
                    {posts.reduce((sum, p) => sum + (p.shares || 0), 0).toLocaleString()}
                  </span>
                </div>
              </div>

              {/* Publications Management Grid */}
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-slate-150 dark:border-slate-800 pb-3">
                  <div>
                    <h3 className="font-display font-black text-base text-slate-800 dark:text-slate-100 uppercase tracking-tight flex items-center gap-2">
                      <BarChart3 className="w-4.5 h-4.5 text-indigo-500" />
                      Moderator Control Hub
                    </h3>
                    <p className="text-[10px] text-slate-400 dark:text-slate-500 font-medium font-sans">
                      Review stats, moderate individual comments, and manage publications in real-time.
                    </p>
                  </div>
                </div>

                {posts.length === 0 ? (
                  <div className="text-center py-16 border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl bg-slate-50/50 dark:bg-slate-950/10">
                    <p className="text-slate-400 font-medium">No publications found. Upload one under the "Upload & Publish" tab!</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {posts.map((post) => {
                      const commentsCount = post.comments?.length || 0;
                      const isExpanded = !!expandedComments[post.id];

                      return (
                        <div
                          key={post.id}
                          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition-all duration-300"
                        >
                          {/* Row Top Section */}
                          <div className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                            {/* Left: Thumbnail & Info */}
                            <div className="flex items-center gap-3.5 min-w-0 flex-1">
                              <div className="w-16 h-11 rounded-lg overflow-hidden bg-slate-900 dark:bg-slate-950 shrink-0 relative flex items-center justify-center border border-slate-200 dark:border-slate-800 shadow-xs">
                                {post.category === "image" ? (
                                  post.embedUrl ? <img src={post.embedUrl} className="w-full h-full object-cover" alt="" /> : null
                                ) : post.category === "video" ? (
                                  <div className="text-indigo-400 font-bold text-[8px] tracking-widest uppercase font-mono">Video</div>
                                ) : (
                                  <div className="text-amber-400 font-bold text-[8px] tracking-widest uppercase font-mono">Text</div>
                                )}
                              </div>
                              <div className="min-w-0">
                                <span className="text-[9px] font-bold text-indigo-500 dark:text-indigo-400 uppercase tracking-wider block">
                                  {post.category} Publication
                                </span>
                                <h4 className="font-bold text-xs text-slate-800 dark:text-slate-200 truncate max-w-[320px] mt-0.5">
                                  {post.category === "text" ? `huryra: "${post.title}"` : post.title}
                                </h4>
                              </div>
                            </div>

                            {/* Center: Stat Badges */}
                            <div className="flex items-center gap-2.5 shrink-0 self-start sm:self-auto">
                              <span className="flex items-center gap-1 bg-slate-50 dark:bg-slate-950 px-2.5 py-1 rounded-lg border border-slate-100 dark:border-slate-800 text-[10px] font-mono text-slate-500">
                                <Eye className="w-3.5 h-3.5 text-blue-400" /> {post.views}
                              </span>
                              <span className="flex items-center gap-1 bg-slate-50 dark:bg-slate-950 px-2.5 py-1 rounded-lg border border-slate-100 dark:border-slate-800 text-[10px] font-mono text-slate-500">
                                <Heart className="w-3.5 h-3.5 text-rose-400 fill-rose-400/10" /> {post.likes}
                              </span>
                              <span className="flex items-center gap-1 bg-slate-50 dark:bg-slate-950 px-2.5 py-1 rounded-lg border border-slate-100 dark:border-slate-800 text-[10px] font-mono text-slate-500">
                                <Share2 className="w-3.5 h-3.5 text-emerald-400" /> {post.shares || 0}
                              </span>
                            </div>

                            {/* Right: Actions */}
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => setExpandedComments(prev => ({ ...prev, [post.id]: !isExpanded }))}
                                className={`px-3 py-1.5 rounded-xl border text-[10px] font-extrabold uppercase tracking-wide flex items-center gap-1.5 cursor-pointer transition-all ${
                                  isExpanded
                                    ? "bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 border-indigo-200 dark:border-indigo-900/30"
                                    : "bg-slate-50 hover:bg-slate-100 dark:bg-slate-950 dark:hover:bg-slate-850 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
                                }`}
                              >
                                <MessageSquare className="w-3.5 h-3.5" />
                                Comments ({commentsCount})
                                {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                              </button>

                              {deleteConfirmId === post.id ? (
                                <div className="flex items-center gap-1 bg-rose-50/50 dark:bg-rose-950/20 border border-rose-100 dark:border-rose-900/30 p-1 rounded-xl">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onDeletePost(post.id);
                                      setDeleteConfirmId(null);
                                    }}
                                    className="px-2 py-1 bg-red-600 hover:bg-red-700 text-white rounded-lg text-[9px] font-extrabold uppercase cursor-pointer transition-colors"
                                  >
                                    Confirm
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setDeleteConfirmId(null)}
                                    className="px-2 py-1 text-slate-400 hover:text-slate-600 text-[9px] font-bold cursor-pointer"
                                  >
                                    No
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setDeleteConfirmId(post.id)}
                                  className="p-1.5 bg-rose-50/30 hover:bg-rose-50 text-rose-500 hover:text-rose-600 dark:bg-rose-950/10 dark:hover:bg-rose-950/30 border border-rose-100/40 dark:border-rose-900/20 rounded-xl cursor-pointer transition-colors"
                                  title="Delete Post"
                                >
                                  <Trash2 className="w-4.5 h-4.5" />
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Expanded Comments Drawer Section */}
                          <AnimatePresence>
                            {isExpanded && (
                              <motion.div
                                initial={{ height: 0, opacity: 0 }}
                                animate={{ height: "auto", opacity: 1 }}
                                exit={{ height: 0, opacity: 0 }}
                                className="border-t border-slate-100 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/10"
                              >
                                <div className="p-4 space-y-3">
                                  <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                                    <span>Comment Moderation Inbox</span>
                                    <span>{commentsCount} comments total</span>
                                  </div>

                                  {post.comments && post.comments.length > 0 ? (
                                    <div className="grid grid-cols-1 gap-2.5 max-h-[250px] overflow-y-auto pr-1">
                                      {post.comments.map((comment, cIdx) => {
                                        const isVoiceComment = comment.startsWith("[VOICE]:");
                                        const voiceUrl = isVoiceComment ? comment.substring(8) : "";

                                        return (
                                          <div
                                            key={cIdx}
                                            className="p-3 rounded-xl bg-white dark:bg-slate-950 border border-slate-150 dark:border-slate-800 shadow-3xs flex items-center justify-between gap-3"
                                          >
                                            <div className="min-w-0 flex-1 text-xs text-slate-700 dark:text-slate-300">
                                              {isVoiceComment ? (
                                                <div className="flex flex-col space-y-1.5">
                                                  <span className="text-[9px] font-bold text-indigo-500 uppercase tracking-wide flex items-center gap-1">
                                                    <Mic className="w-2.5 h-2.5 text-indigo-500 animate-pulse" /> Voice Comment
                                                  </span>
                                                  <audio src={voiceUrl} controls className="h-7 w-full max-w-[280px] rounded" />
                                                </div>
                                              ) : (
                                                comment
                                              )}
                                            </div>
                                            <button
                                              type="button"
                                              onClick={() => onDeleteComment(post.id, comment)}
                                              className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-rose-50 dark:hover:bg-rose-950/20 rounded-lg cursor-pointer transition-colors"
                                              title="Delete comment"
                                            >
                                              <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  ) : (
                                    <div className="text-center py-6 text-slate-400 text-xs">
                                      No comments published yet under this post.
                                    </div>
                                  )}
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {/* Tab 2: Slideshow Management */}
          {activeTab === "slides" && (
            <motion.div
              key="slides-tab"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-8"
            >
              {/* Form Side */}
              <div className="lg:col-span-5 space-y-6">
                <div className="p-5 bg-slate-50/50 dark:bg-slate-950/30 rounded-2xl border border-slate-100 dark:border-slate-800/50">
                  <h3 className="font-display font-bold text-lg mb-4 flex items-center gap-2">
                    <Plus className="w-5 h-5 text-indigo-500" /> Add Slideshow Banner
                  </h3>

                  <form onSubmit={handleSlideSubmit} className="space-y-4">
                    {/* Slide Heading */}
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                        Slide Heading/Caption
                      </label>
                      <input
                        id="admin-slide-title"
                        type="text"
                        placeholder="e.g. Dynamic Photographic Studio"
                        value={slideTitle}
                        onChange={(e) => setSlideTitle(e.target.value)}
                        className="w-full px-4.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 text-sm transition-all"
                      />
                    </div>

                    {/* Image URL link */}
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                        Image URL Link
                      </label>
                      <input
                        id="admin-slide-url"
                        type="text"
                        placeholder="Paste image URL here..."
                        value={slideUrl}
                        onChange={(e) => setSlideUrl(e.target.value)}
                        className="w-full px-4.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 text-sm transition-all font-mono text-xs"
                      />
                      <span className="block text-[10px] text-slate-400 dark:text-slate-500 mt-1 leading-normal">
                        Note: Slideshow automatically rotates images every 2 seconds.
                      </span>
                    </div>

                    {addSlideError && (
                      <div className="text-xs font-semibold text-red-600 bg-red-50 dark:bg-red-950/20 p-3 rounded-xl border border-red-100 dark:border-red-900/30">
                        {addSlideError}
                      </div>
                    )}

                    {addSlideSuccess && (
                      <div className="text-xs font-semibold text-green-600 bg-green-50 dark:bg-green-950/20 p-3 rounded-xl border border-green-100 dark:border-green-900/30">
                        Slideshow image banner added successfully!
                      </div>
                    )}

                    <button
                      id="save-slide-btn"
                      type="submit"
                      className="w-full py-3 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-bold tracking-wider text-xs uppercase shadow-lg shadow-indigo-600/15 cursor-pointer transition-all flex items-center justify-center gap-2"
                    >
                      <Plus className="w-4 h-4" />
                      Add Banner
                    </button>
                  </form>
                </div>
              </div>

              {/* List View Side */}
              <div className="lg:col-span-7">
                <h3 className="font-display font-bold text-lg mb-4">Slideshow Banner Deck</h3>

                {slides.length === 0 ? (
                  <div className="text-center py-12 border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl bg-slate-50/50 dark:bg-slate-950/10">
                    <p className="text-slate-400 font-medium">No banner slides configured. Add one from the left!</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {slides.map((slide) => (
                      <div
                        key={slide.id}
                        className="group relative flex flex-col rounded-2xl overflow-hidden bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 p-3.5 gap-3"
                      >
                        <div className="aspect-video w-full rounded-xl overflow-hidden bg-slate-950 border border-slate-300 dark:border-slate-800 relative">
                          <img
                            src={resolvePostUrls(slide.url, "image").embedUrl}
                            alt={slide.title}
                            className="w-full h-full object-cover group-hover:scale-102 transition-transform duration-300"
                            referrerPolicy="no-referrer"
                            onError={(e) => {
                              e.currentTarget.src = "https://images.unsplash.com/photo-1536440136628-849c177e76a1?w=600&auto=format&fit=crop&q=60";
                            }}
                          />
                        </div>
                        <div className="flex items-center justify-between gap-4">
                          <div className="min-w-0">
                            <h4 className="font-semibold text-xs text-slate-800 dark:text-slate-200 truncate">
                              {slide.title}
                            </h4>
                          </div>
                          {deleteSlideConfirmId === slide.id ? (
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                id={`admin-confirm-delete-slide-${slide.id}`}
                                onClick={() => {
                                  onDeleteSlide(slide.id);
                                  setDeleteSlideConfirmId(null);
                                }}
                                className="px-2 py-1 bg-red-600 hover:bg-red-700 text-white rounded-lg text-[9px] font-bold uppercase tracking-wider transition-all cursor-pointer shadow-sm"
                              >
                                Confirm
                              </button>
                              <button
                                id={`admin-cancel-delete-slide-${slide.id}`}
                                onClick={() => setDeleteSlideConfirmId(null)}
                                className="text-[10px] font-semibold text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              id={`admin-delete-slide-${slide.id}`}
                              onClick={() => setDeleteSlideConfirmId(slide.id)}
                              className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/20 rounded-lg transition-all cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {/* Tab 5: User Chats Panel */}
          {activeTab === "messages" && (
            <motion.div
              key="messages-tab"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-8"
            >
              {/* Left Column: List of Chats */}
              <div className="lg:col-span-4 p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-sm flex flex-col h-[520px]">
                <div className="flex items-center justify-between mb-4 border-b border-slate-100 dark:border-slate-800 pb-3">
                  <h3 className="font-display font-black text-sm text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                    <MessageSquare className="w-4 h-4 text-indigo-500 animate-pulse" />
                    <span>Inbound User Chats</span>
                  </h3>
                  <span className="text-[10px] font-mono bg-indigo-50 dark:bg-indigo-950/40 text-indigo-500 px-2 py-0.5 rounded-sm font-bold">
                    ACTIVE THREADS
                  </span>
                </div>

                {/* Chats list */}
                <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                  {allUsers.filter(u => adminMessages.some(m => m.chatId === `admin_${u.uid}`)).length === 0 ? (
                    <div className="text-center py-16 text-slate-400 dark:text-slate-500 text-xs">
                      No customer support queries received yet from fanpage users.
                    </div>
                  ) : (
                    allUsers
                      .filter(u => adminMessages.some(m => m.chatId === `admin_${u.uid}`))
                      .map((u) => {
                        const chatId = `admin_${u.uid}`;
                        const lastMsg = [...adminMessages].reverse().find(m => m.chatId === chatId);
                        const isSelected = selectedUserChat?.uid === u.uid;

                        return (
                          <button
                            key={u.uid}
                            onClick={() => {
                              playSound("click");
                              setSelectedUserChat(u);
                            }}
                            className={`w-full flex items-center gap-3 p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                              isSelected
                                ? "bg-indigo-50/70 dark:bg-indigo-950/20 border-indigo-200 dark:border-indigo-900/50"
                                : "border-slate-100 dark:border-slate-800/60 bg-transparent hover:bg-slate-50 dark:hover:bg-slate-950/40"
                            }`}
                          >
                            <div className="relative w-10 h-10 shrink-0">
                              <img
                                src={u.photoUrl || "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80"}
                                alt={u.name}
                                className="w-full h-full object-cover rounded-full"
                              />
                              {u.online && (
                                <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-500 border-2 border-white dark:border-slate-900 rounded-full animate-ping" />
                              )}
                            </div>

                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between">
                                <span className="font-display font-bold text-xs truncate text-slate-800 dark:text-slate-100">
                                  {u.name}
                                </span>
                                {lastMsg && (
                                  <span className="text-[9px] text-slate-400 shrink-0 font-mono">
                                    {new Date(lastMsg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                  </span>
                                )}
                              </div>
                              <p className="text-[10px] text-slate-400 dark:text-slate-500 truncate mt-0.5">
                                {lastMsg ? lastMsg.text : "Empty conversation"}
                              </p>
                            </div>
                          </button>
                        );
                      })
                  )}
                </div>
              </div>

              {/* Right Column: Chat Window Responder */}
              <div className="lg:col-span-8">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-sm h-[520px] flex flex-col overflow-hidden relative">
                  {selectedUserChat ? (
                    <div className="flex flex-col h-full">
                      {/* Responder Header */}
                      <div className="p-4 border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-950/20 flex items-center justify-between shrink-0">
                        <div className="flex items-center gap-3">
                          <img
                            src={selectedUserChat.photoUrl || "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80"}
                            alt={selectedUserChat.name}
                            className="w-10 h-10 rounded-full object-cover"
                          />
                          <div>
                            <h4 className="font-display font-bold text-xs text-slate-800 dark:text-slate-100">
                              {selectedUserChat.name}
                            </h4>
                            <span className="text-[9px] font-mono text-indigo-500">
                              @{selectedUserChat.username}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 px-2.5 py-1 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 text-[10px] font-semibold rounded-full border border-indigo-500/20">
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Direct Support Channel</span>
                        </div>
                      </div>

                      {/* Messages Stream */}
                      <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/20 dark:bg-slate-950/5">
                        {adminMessages
                          .filter((m) => m.chatId === `admin_${selectedUserChat.uid}`)
                          .map((m) => {
                            const isMe = m.senderId === "admin";
                            return (
                              <div
                                key={m.id}
                                className={`flex ${isMe ? "justify-end" : "justify-start"}`}
                              >
                                <div className="max-w-[75%] space-y-0.5">
                                  <span className="block text-[8px] font-semibold text-slate-400 px-1">
                                    {isMe ? "You (Admin)" : m.senderName}
                                  </span>
                                  <div
                                    className={`px-4 py-2.5 rounded-2xl text-xs ${
                                      isMe
                                        ? "bg-indigo-600 text-white rounded-tr-none"
                                        : "bg-white dark:bg-slate-850 border border-slate-250 dark:border-slate-800 text-slate-800 dark:text-slate-100 rounded-tl-none shadow-xs"
                                    }`}
                                  >
                                    <p className="leading-relaxed break-words">{m.text}</p>
                                  </div>
                                  <span className="block text-[8px] font-mono text-slate-400 text-right px-1">
                                    {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                        <div ref={adminMessageEndRef} />
                      </div>

                      {/* Reply Box */}
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          if (!adminReplyText.trim()) return;

                          const textToSend = adminReplyText.trim();
                          setAdminReplyText("");

                          try {
                            await addDoc(collection(db, "messages"), {
                              chatId: `admin_${selectedUserChat.uid}`,
                              senderId: "admin",
                              senderName: adminSettings.adminName || "Admin Curator",
                              senderPhoto: adminSettings.adminPhotoUrl || "",
                              text: textToSend,
                              createdAt: Date.now(),
                              isEncrypted: false,
                              recipientId: selectedUserChat.uid,
                            });
                            playSound("success");
                          } catch (err) {
                            console.error("Error sending admin reply:", err);
                          }
                        }}
                        className="p-3 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-2 shrink-0"
                      >
                        <input
                          type="text"
                          required
                          placeholder={`Reply to ${selectedUserChat.name}...`}
                          value={adminReplyText}
                          onChange={(e) => setAdminReplyText(e.target.value)}
                          className="flex-1 px-4 py-2 border rounded-xl text-xs bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:ring-1 focus:ring-indigo-500 focus:outline-none"
                        />
                        <button
                          type="submit"
                          className="p-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl shadow-md transition-all shrink-0 cursor-pointer"
                        >
                          <Send className="w-4 h-4" />
                        </button>
                      </form>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center h-full p-6 text-center space-y-4">
                      <div className="w-14 h-14 bg-indigo-500/10 text-indigo-500 flex items-center justify-center rounded-full">
                        <MessageSquare className="w-7 h-7 animate-bounce" />
                      </div>
                      <div>
                        <h4 className="font-display font-bold text-sm text-slate-800 dark:text-slate-200">
                          Support Chat Desk
                        </h4>
                        <p className="text-xs text-slate-400 dark:text-slate-500 max-w-sm mt-1">
                          Select one of the incoming user queries from the inbox list on the left to review history and reply in real-time.
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          )}

          {/* Tab 4: Profile & Verification Settings */}
          {activeTab === "settings" && (
            <motion.div
              key="settings-tab"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-8"
            >
              {/* Profile Card Preview Side */}
              <div className="lg:col-span-5 space-y-6 animate-fade-in">
                <div className="p-5 bg-slate-50/50 dark:bg-slate-950/30 rounded-2xl border border-slate-100 dark:border-slate-800/50 text-center relative overflow-hidden">
                  <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-blue-500 via-indigo-500 to-purple-500" />
                  
                  <h3 className="font-display font-bold text-sm uppercase tracking-wider text-slate-400 mb-6 flex items-center justify-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-indigo-500 animate-pulse" /> Live Preview
                  </h3>

                  <div className="relative mb-4 mx-auto w-24 h-24 sm:w-28 sm:h-28 rounded-full p-1 border border-indigo-500/30 dark:border-indigo-500/50 bg-slate-50 dark:bg-slate-950 shadow-md overflow-hidden">
                    <img
                      src={settingsPhotoUrl || "/src/assets/images/admin_profile_1782843481496.jpg"}
                      alt="Profile preview"
                      className="w-full h-full object-cover rounded-full"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = "/src/assets/images/admin_profile_1782843481496.jpg";
                      }}
                      referrerPolicy="no-referrer"
                    />
                  </div>

                  <div className="flex items-center justify-center gap-1.5 mb-2">
                    <h4 className="font-display font-black text-lg tracking-tight text-slate-900 dark:text-slate-100">
                      {settingsName || "huryra"}
                    </h4>
                    <VerifiedTick styleName={settingsTickStyle} />
                  </div>

                  <p className="text-[10px] font-mono text-indigo-500 font-bold uppercase tracking-wider mb-2">
                    Verified Owner Profile
                  </p>
                  
                  <div className="text-[10px] text-slate-400 dark:text-slate-500 text-center leading-normal px-4">
                    Changes reflect immediately in the public posts feed and the profile modal once updated.
                  </div>
                </div>

                {/* Display instructions/notes */}
                <div className="p-4 bg-indigo-50/40 dark:bg-indigo-950/10 rounded-2xl border border-indigo-100/40 dark:border-indigo-900/30">
                  <h4 className="font-semibold text-xs text-indigo-700 dark:text-indigo-400 flex items-center gap-1.5 mb-1.5">
                    <AlertCircle className="w-4 h-4" /> Google Drive Link Resolution
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-normal">
                    When you paste a Google Drive share link (e.g. <code className="font-mono text-xs text-indigo-600 dark:text-indigo-400 text-clip overflow-hidden">https://drive.google.com/file/d/xxxx/view</code>), the system automatically converts it to a fast direct hotlink.
                  </p>
                </div>
              </div>

              {/* Form Controls Side */}
              <div className="lg:col-span-7 space-y-6">
                
                {/* Alert Messages */}
                {settingsSuccess && (
                  <div className="text-xs font-semibold text-green-600 bg-green-50 dark:bg-green-950/20 p-3 rounded-xl border border-green-100 dark:border-green-900/30 flex items-center gap-2">
                    <Check className="w-4 h-4" /> {settingsSuccess}
                  </div>
                )}
                {settingsError && (
                  <div className="text-xs font-semibold text-red-600 bg-red-50 dark:bg-red-950/20 p-3 rounded-xl border border-red-100 dark:border-red-900/30 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4" /> {settingsError}
                  </div>
                )}

                {/* Name Update Form Card */}
                <div className="p-5 bg-slate-50/50 dark:bg-slate-950/30 rounded-2xl border border-slate-100 dark:border-slate-800/50 space-y-3">
                  <h3 className="font-display font-bold text-sm tracking-tight flex items-center gap-2 text-slate-800 dark:text-slate-200">
                    <User className="w-4.5 h-4.5 text-indigo-500" /> Change Name
                  </h3>
                  <div className="flex flex-col sm:flex-row gap-3">
                    <input
                      type="text"
                      placeholder="Enter new admin name..."
                      value={settingsName}
                      onChange={(e) => setSettingsName(e.target.value)}
                      className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 text-sm transition-all"
                    />
                    <button
                      onClick={async () => {
                        if (!settingsName.trim()) {
                          setSettingsError("Name cannot be empty.");
                          return;
                        }
                        setSavingSettings(true);
                        setSettingsSuccess(null);
                        setSettingsError(null);
                        try {
                          await onUpdateAdminSettings({
                            ...adminSettings,
                            adminName: settingsName.trim(),
                          });
                          setSettingsSuccess("Admin name updated successfully!");
                          setTimeout(() => setSettingsSuccess(null), 3000);
                        } catch {
                          setSettingsError("Failed to update admin name.");
                        } finally {
                          setSavingSettings(false);
                        }
                      }}
                      disabled={savingSettings}
                      className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-xl font-bold text-xs uppercase transition-all tracking-wider shrink-0 cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      {savingSettings ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                      Update Name
                    </button>
                  </div>
                </div>

                {/* Profile Photo Update Form Card */}
                <div className="p-5 bg-slate-50/50 dark:bg-slate-950/30 rounded-2xl border border-slate-100 dark:border-slate-800/50 space-y-3">
                  <h3 className="font-display font-bold text-sm tracking-tight flex items-center gap-2 text-slate-800 dark:text-slate-200">
                    <ImageIcon className="w-4.5 h-4.5 text-indigo-500" /> Change Profile Photo URL
                  </h3>
                  <div className="flex flex-col space-y-3">
                    <input
                      type="text"
                      placeholder="Paste image URL or Google Drive share link..."
                      value={settingsPhotoUrl}
                      onChange={(e) => setSettingsPhotoUrl(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 text-xs font-mono transition-all"
                    />
                    <button
                      onClick={async () => {
                        if (!settingsPhotoUrl.trim()) {
                          setSettingsError("Photo URL cannot be empty.");
                          return;
                        }
                        setSavingSettings(true);
                        setSettingsSuccess(null);
                        setSettingsError(null);
                        try {
                          // Resolve Google Drive URLs automatically
                          const resolved = resolvePostUrls(settingsPhotoUrl.trim(), "image");
                          const finalUrl = resolved.embedUrl || settingsPhotoUrl.trim();
                          
                          // In case resolved differs, show resolved url in inputs as feedback
                          setSettingsPhotoUrl(finalUrl);

                          await onUpdateAdminSettings({
                            ...adminSettings,
                            adminPhotoUrl: finalUrl,
                          });
                          setSettingsSuccess("Profile photo URL updated successfully!");
                          setTimeout(() => setSettingsSuccess(null), 3000);
                        } catch {
                          setSettingsError("Failed to update profile photo URL.");
                        } finally {
                          setSavingSettings(false);
                        }
                      }}
                      disabled={savingSettings}
                      className="w-full sm:w-auto self-end px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-xl font-bold text-xs uppercase transition-all tracking-wider cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      {savingSettings ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                      Update Profile Photo
                    </button>
                  </div>
                </div>

                {/* Verified Tick Selection Form Card (7 Styles) */}
                <div className="p-5 bg-slate-50/50 dark:bg-slate-950/30 rounded-2xl border border-slate-100 dark:border-slate-800/50 space-y-4">
                  <div>
                    <h3 className="font-display font-bold text-sm tracking-tight flex items-center gap-2 text-slate-800 dark:text-slate-200">
                      <BadgeCheck className="w-4.5 h-4.5 text-indigo-500" /> Change Verification Badge (7 Kinds)
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Select one of the 7 beautifully animated custom styles for your publisher badge.
                    </p>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {(["classic", "neon", "golden", "emerald", "mystic", "ruby", "rainbow"] as const).map((style) => (
                      <button
                        key={style}
                        type="button"
                        onClick={() => {
                          playSound("click");
                          setSettingsTickStyle(style);
                        }}
                        className={`p-3 rounded-xl border flex flex-col items-center justify-center gap-2 transition-all cursor-pointer text-center relative overflow-hidden ${
                          settingsTickStyle === style
                            ? "bg-indigo-50/80 dark:bg-indigo-950/30 border-indigo-300 dark:border-indigo-900 text-indigo-600 dark:text-indigo-400 font-bold ring-2 ring-indigo-500/20"
                            : "border-slate-200 dark:border-slate-800 bg-transparent text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800/50 hover:text-slate-800 dark:hover:text-slate-200"
                        }`}
                      >
                        <VerifiedTick styleName={style} />
                        <span className="text-[10px] font-mono capitalize">{style}</span>
                        {settingsTickStyle === style && (
                          <div className="absolute top-1 right-1 w-2 h-2 rounded-full bg-indigo-500" />
                        )}
                      </button>
                    ))}
                  </div>

                </div>

                {/* APP BRANDING & LOGO CUSTOMIZER */}
                <div className="p-5 bg-slate-50/50 dark:bg-slate-950/30 rounded-2xl border border-slate-100 dark:border-slate-800/50 space-y-6">
                  <div>
                    <h3 className="font-display font-black text-sm tracking-tight flex items-center gap-2 text-slate-800 dark:text-slate-200">
                      <Sparkles className="w-4.5 h-4.5 text-indigo-500" /> App Branding & Logo Customizer
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Configure the public brand name, font style, theme colors, and logo symbol of your application.
                    </p>
                  </div>

                  {/* App Name & Google Drive Logo Link */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                        App Display Name
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Social xx"
                        value={settingsAppName}
                        onChange={(e) => setSettingsAppName(e.target.value)}
                        className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 text-sm transition-all"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                        Google Drive Logo URL (Override)
                      </label>
                      <input
                        type="text"
                        placeholder="Paste Google Drive share link here..."
                        value={settingsAppLogoUrl}
                        onChange={(e) => setSettingsAppLogoUrl(e.target.value)}
                        className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 text-xs font-mono transition-all"
                      />
                    </div>
                  </div>

                  {/* Font Style Selection */}
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                      Choose Display Font Family
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      {[
                        { key: "sans", label: "Inter", class: "font-sans font-bold" },
                        { key: "display", label: "Space Grotesk", class: "font-display font-bold" },
                        { key: "mono", label: "JetBrains Mono", class: "font-mono text-xs font-bold" },
                        { key: "outfit", label: "Outfit Theme", class: "font-outfit font-black" },
                        { key: "serifLux", label: "Playfair Display", class: "font-serif-lux font-bold" },
                        { key: "bebas", label: "Bebas Neue", class: "font-bebas text-lg font-bold" },
                        { key: "cinzel", label: "Cinzel Serif", class: "font-cinzel font-bold" },
                      ].map((f) => (
                        <button
                          key={f.key}
                          type="button"
                          onClick={() => {
                            playSound("click");
                            setSettingsAppFont(f.key);
                          }}
                          className={`p-2.5 rounded-xl border flex flex-col items-center justify-center gap-1 transition-all cursor-pointer text-center ${
                            settingsAppFont === f.key
                              ? "bg-indigo-50/80 dark:bg-indigo-950/30 border-indigo-300 dark:border-indigo-900 text-indigo-600 dark:text-indigo-400 font-bold ring-2 ring-indigo-500/10"
                              : "border-slate-200 dark:border-slate-800 bg-transparent text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800/40"
                          }`}
                        >
                          <span className={`${f.class} text-xs truncate max-w-full`}>{f.label}</span>
                          <span className="text-[8px] text-slate-400 font-mono">Select</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Gradient Style Selection */}
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                      Choose Branding Gradient Style
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      {[
                        { key: "cyber", label: "Cyber Neon", desc: "Blue-Indigo-Pink" },
                        { key: "sunset", label: "Warm Sunset", desc: "Amber-Rose-Pink" },
                        { key: "gold", label: "Gold Premium", desc: "Golden Shimmer" },
                        { key: "emerald", label: "Emerald Mint", desc: "Teal-Emerald-Green" },
                        { key: "ice", label: "Electric Ice", desc: "Cyan-Sky-Indigo" },
                        { key: "solid", label: "Classic Solid", desc: "High Contrast Slate" },
                      ].map((s) => (
                        <button
                          key={s.key}
                          type="button"
                          onClick={() => {
                            playSound("click");
                            setSettingsAppStyle(s.key);
                          }}
                          className={`p-2.5 rounded-xl border flex flex-col items-center justify-center transition-all cursor-pointer text-center ${
                            settingsAppStyle === s.key
                              ? "bg-indigo-50/80 dark:bg-indigo-950/30 border-indigo-300 dark:border-indigo-900 ring-2 ring-indigo-500/10"
                              : "border-slate-200 dark:border-slate-800 bg-transparent text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800/40"
                          }`}
                        >
                          <span className="text-xs font-bold text-slate-800 dark:text-slate-100">{s.label}</span>
                          <span className="text-[8px] text-slate-400 font-mono mt-0.5">{s.desc}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Logo Icon Selection (20 Kinds Grid) */}
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                      Choose Built-In Logo Symbol (20 Presets)
                    </label>
                    <div className="grid grid-cols-4 sm:grid-cols-10 gap-2">
                      {[
                        { key: "Trans", icon: "⚧️" },
                        { key: "Sparkles", icon: "✨" },
                        { key: "Flame", icon: "🔥" },
                        { key: "Film", icon: "🎬" },
                        { key: "Video", icon: "📹" },
                        { key: "Image", icon: "🖼️" },
                        { key: "Mic", icon: "🎙️" },
                        { key: "Heart", icon: "💖" },
                        { key: "Award", icon: "🏆" },
                        { key: "Shield", icon: "🛡️" },
                        { key: "Globe", icon: "🌐" },
                        { key: "Crown", icon: "👑" },
                        { key: "Star", icon: "⭐" },
                        { key: "Play", icon: "▶️" },
                        { key: "Music", icon: "🎵" },
                        { key: "Camera", icon: "📷" },
                        { key: "MessageSquare", icon: "💬" },
                        { key: "Users", icon: "👥" },
                        { key: "Zap", icon: "⚡" },
                        { key: "Smartphone", icon: "📱" },
                      ].map((logoPreset) => (
                        <button
                          key={logoPreset.key}
                          type="button"
                          onClick={() => {
                            playSound("click");
                            setSettingsAppLogo(logoPreset.key);
                          }}
                          className={`p-2 rounded-xl border flex flex-col items-center justify-center gap-1 transition-all cursor-pointer text-center relative ${
                            settingsAppLogo === logoPreset.key
                              ? "bg-indigo-50/80 dark:bg-indigo-950/30 border-indigo-300 dark:border-indigo-900 text-indigo-600 dark:text-indigo-400 font-bold ring-2 ring-indigo-500/10"
                              : "border-slate-200 dark:border-slate-800 bg-transparent text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800/40"
                          }`}
                          title={logoPreset.key}
                        >
                          <span className="text-xl">{logoPreset.icon}</span>
                          <span className="text-[7px] text-slate-400 select-none truncate max-w-full font-mono">{logoPreset.key}</span>
                          {settingsAppLogo === logoPreset.key && (
                            <div className="absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full bg-indigo-500" />
                          )}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Save Branding Controls */}
                  <div className="flex justify-end pt-2 border-t border-slate-100 dark:border-slate-800/60">
                    <button
                      onClick={async () => {
                        setSavingSettings(true);
                        setSettingsSuccess(null);
                        setSettingsError(null);
                        try {
                          await onUpdateAdminSettings({
                            ...adminSettings,
                            appName: settingsAppName.trim(),
                            appFont: settingsAppFont,
                            appStyle: settingsAppStyle,
                            appLogo: settingsAppLogo,
                            appLogoUrl: settingsAppLogoUrl.trim(),
                          });
                          setSettingsSuccess("App branding & style customizer updated successfully!");
                          setTimeout(() => setSettingsSuccess(null), 3000);
                        } catch {
                          setSettingsError("Failed to update app branding.");
                        } finally {
                          setSavingSettings(false);
                        }
                      }}
                      disabled={savingSettings}
                      className="w-full sm:w-auto px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-xl font-bold text-xs uppercase transition-all tracking-wider cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      {savingSettings ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                      Save Branding & Logo
                    </button>
                  </div>
                </div>

                {/* TEMPORARY FEATURE ACCESS CONTROL ENGINE */}
                <div className="p-5 bg-slate-50/50 dark:bg-slate-950/30 rounded-2xl border border-slate-100 dark:border-slate-800/50 space-y-5">
                  <div>
                    <h3 className="font-display font-black text-sm tracking-tight flex items-center gap-2 text-slate-800 dark:text-slate-200">
                      <Ban className="w-4.5 h-4.5 text-indigo-500" /> Temporary Feature Block Switchboard
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Temporarily lock down application actions or sections for a set time (10 min, 1 hour, a day, or a week). Users trying to execute them will see a red lock screen with custom contact cues.
                    </p>
                  </div>

                  {/* Selector Block */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                        Select Feature to Block
                      </label>
                      <select
                        value={selectedFeatureToBlock}
                        onChange={(e) => setSelectedFeatureToBlock(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 rounded-xl text-xs text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-indigo-500/20"
                      >
                        <option value="like_post">❤️ Like & Reaction System</option>
                        <option value="post_comment">💬 Commenting & View System</option>
                        <option value="voice_msg">🎙️ Recording & Voice Notes</option>
                        <option value="eighteen_plus">🔥 18+ Live Adults Section</option>
                        <option value="slideshow_banners">🖼️ Slide Banners Header</option>
                        <option value="soundboard_effects">🔊 Studio FX Soundboard</option>
                        <option value="guestbook_sign">✨ Signature Board Sign-in</option>
                        <option value="chat_system">📡 Community Live Chat Room</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                        Set Duration Limit
                      </label>
                      <select
                        value={blockDurationType}
                        onChange={(e) => setBlockDurationType(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 rounded-xl text-xs text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-indigo-500/20"
                      >
                        <option value="10_minutes">⏳ 10 Minutes Lock</option>
                        <option value="1_hour">⏳ 1 Hour Lock</option>
                        <option value="1_day">⏳ 1 Day Lock</option>
                        <option value="1_week">⏳ 1 Week Lock</option>
                        <option value="unblock">🟢 ENABLE NOW (Turn back ON)</option>
                      </select>
                    </div>

                    <div className="flex items-end">
                      <button
                        type="button"
                        onClick={async () => {
                          setSavingSettings(true);
                          setSettingsSuccess(null);
                          setSettingsError(null);
                          try {
                            const blockedUntilObj = { ...(adminSettings.blockedUntil || {}) };
                            if (blockDurationType === "unblock") {
                              delete blockedUntilObj[selectedFeatureToBlock];
                            } else {
                              let addMs = 0;
                              switch (blockDurationType) {
                                case "10_minutes": addMs = 10 * 60 * 1000; break;
                                case "1_hour": addMs = 60 * 60 * 1000; break;
                                case "1_day": addMs = 24 * 60 * 60 * 1000; break;
                                case "1_week": addMs = 7 * 24 * 60 * 60 * 1000; break;
                              }
                              blockedUntilObj[selectedFeatureToBlock] = Date.now() + addMs;
                            }

                            await onUpdateAdminSettings({
                              ...adminSettings,
                              blockedUntil: blockedUntilObj,
                            });
                            setSettingsSuccess(`Feature restriction updated successfully!`);
                            setTimeout(() => setSettingsSuccess(null), 3000);
                          } catch {
                            setSettingsError("Failed to update feature restriction.");
                          } finally {
                            setSavingSettings(false);
                          }
                        }}
                        disabled={savingSettings}
                        className="w-full py-2.5 bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white rounded-xl font-bold text-xs uppercase tracking-wider transition-all cursor-pointer flex items-center justify-center gap-1.5"
                      >
                        {savingSettings ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Ban className="w-3.5 h-3.5" />}
                        Apply Access State
                      </button>
                    </div>
                  </div>

                  {/* Switchboard Real-time Lock Status List */}
                  <div className="pt-2">
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                      Current Switchboard Action Directory
                    </label>

                    <div className="space-y-2 max-h-60 overflow-y-auto scrollbar-none">
                      {[
                        { id: "like_post", label: "Reaction/Like interactions" },
                        { id: "post_comment", label: "Publications Comment section" },
                        { id: "voice_msg", label: "Voice posts & live audio player" },
                        { id: "eighteen_plus", label: "18+ Adult Live Premium section" },
                        { id: "slideshow_banners", label: "Carousel Slide Header Banners" },
                        { id: "soundboard_effects", label: "Synthesizer Atmosphere FX console" },
                        { id: "guestbook_sign", label: "Interactive Signature Board writing" },
                        { id: "chat_system", label: "Community Live Chat Room" },
                      ].map((feat) => {
                        const blockedAt = (adminSettings.blockedUntil || {})[feat.id] || 0;
                        const isLocked = blockedAt > Date.now();
                        const diffSec = Math.ceil((blockedAt - Date.now()) / 1000);
                        
                        let countdownStr = "";
                        if (isLocked) {
                          const hrs = Math.floor(diffSec / 3600);
                          const mins = Math.floor((diffSec % 3600) / 60);
                          const secs = diffSec % 60;
                          
                          if (hrs > 0) countdownStr = `${hrs}h ${mins}m left`;
                          else if (mins > 0) countdownStr = `${mins}m ${secs}s left`;
                          else countdownStr = `${secs}s left`;
                        }

                        return (
                          <div key={feat.id} className="p-3 bg-white dark:bg-slate-950 border border-slate-150 dark:border-slate-800 rounded-xl flex items-center justify-between text-xs gap-3">
                            <div>
                              <p className="font-bold text-slate-800 dark:text-slate-100">{feat.label}</p>
                              {isLocked ? (
                                <p className="text-[10px] text-rose-500 font-mono font-bold mt-0.5">
                                  Blocked (until: {new Date(blockedAt).toLocaleTimeString()} - {countdownStr})
                                </p>
                              ) : (
                                <p className="text-[10px] text-emerald-500 font-mono font-bold mt-0.5">
                                  🟢 Active & Working
                                </p>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={async () => {
                                playSound("click");
                                const blockedUntilObj = { ...(adminSettings.blockedUntil || {}) };
                                if (isLocked) {
                                  delete blockedUntilObj[feat.id];
                                } else {
                                  // Quick 1 day block
                                  blockedUntilObj[feat.id] = Date.now() + 24 * 60 * 60 * 1000;
                                }
                                await onUpdateAdminSettings({
                                  ...adminSettings,
                                  blockedUntil: blockedUntilObj,
                                });
                              }}
                              className={`px-3 py-1.5 rounded-lg font-mono text-[10px] uppercase font-bold tracking-wider transition-all cursor-pointer shrink-0 ${
                                isLocked
                                  ? "bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900/40 hover:bg-emerald-100"
                                  : "bg-red-50 dark:bg-red-950/20 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900/40 hover:bg-red-100"
                              }`}
                            >
                              {isLocked ? "Toggle ON" : "Quick Lock"}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

              </div>
            </motion.div>
          )}

          {activeTab === "users" && (
            <motion.div
              key="users-tab"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-8 animate-fade-in"
            >
              {/* BRAND NEW CREATIVE FEATURE: INTERACTIVE CINEMATIC STUDIO SOUNDBOARD CONSOLE */}
              <div className="p-6 bg-gradient-to-r from-slate-900 via-indigo-950 to-purple-950 rounded-3xl border border-indigo-500/20 text-white shadow-xl relative overflow-hidden">
                <div className="absolute right-0 top-0 -mt-10 -mr-10 w-48 h-48 bg-indigo-500/10 rounded-full blur-2xl pointer-events-none" />
                <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
                  <div className="space-y-1.5">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-indigo-500/20 border border-indigo-400/30 text-indigo-300 rounded-full text-[10px] font-black tracking-widest uppercase">
                      <Radio className="w-3.5 h-3.5 animate-pulse" />
                      <span>Studio Atmosphere Engine</span>
                    </div>
                    <h3 className="font-display font-black text-xl tracking-tight text-white">
                      Cinematic FX Soundboard Console
                    </h3>
                    <p className="text-xs text-slate-300 max-w-xl leading-relaxed">
                      Broadcast real-time high-fidelity synthesizer soundscapes directly. Perfect for testing physical frequency responses or audio-cue engagement loops during live curation.
                    </p>
                  </div>

                  {/* Soundboard Buttons Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 shrink-0">
                    {[
                      { key: "laser" as const, label: "Cyber Laser", desc: "Sawtooth chirp" },
                      { key: "ambient_uplift" as const, label: "Celestial Sweep", desc: "Sine scale up" },
                      { key: "cosmic_ping" as const, label: "Cosmic Echo", desc: "Echoed resonance" },
                      { key: "bass_drop" as const, label: "Sub-Bass 808", desc: "Low-frequency drop" },
                      { key: "cinematic_swell" as const, label: "Epic Swell", desc: "Triangle triad" }
                    ].map((sfx) => (
                      <button
                        key={sfx.key}
                        onClick={() => {
                          playSound(sfx.key);
                        }}
                        className="p-3 bg-white/5 hover:bg-white/12 border border-white/10 hover:border-indigo-400/40 rounded-2xl transition-all text-center group cursor-pointer flex flex-col items-center justify-center gap-1"
                      >
                        <Volume2 className="w-4 h-4 text-indigo-400 group-hover:scale-110 transition-transform" />
                        <span className="text-[10px] font-bold text-white tracking-wide">{sfx.label}</span>
                        <span className="text-[8px] text-slate-400 font-mono">{sfx.desc}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* TWO COLUMN GRID FOR USERS AND SUPPORT REQUESTS */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                
                {/* COLUMN 1: REGISTERED USERS DIRECTORY (7 cols) */}
                <div className="lg:col-span-7 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <h3 className="font-display font-black text-lg tracking-tight text-slate-900 dark:text-slate-100 flex items-center gap-2">
                        <Users className="w-5 h-5 text-indigo-500" /> Member Directory
                      </h3>
                      <p className="text-xs text-slate-400">
                        Search and manage access permissions for all registered accounts.
                      </p>
                    </div>

                    {/* Search Input */}
                    <div className="relative w-full sm:w-64 shrink-0">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                      <input
                        type="text"
                        placeholder="Search name, username, email..."
                        value={userSearchQuery}
                        onChange={(e) => setUserSearchQuery(e.target.value)}
                        className="w-full pl-9 pr-3 py-2 border rounded-xl text-xs bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-indigo-500/40 focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Users List Box */}
                  <div className="border border-slate-150 dark:border-slate-800/80 rounded-2xl overflow-hidden bg-white dark:bg-slate-900 shadow-sm divide-y divide-slate-100 dark:divide-slate-800">
                    {allUsers.length === 0 ? (
                      <div className="p-12 text-center text-slate-400 space-y-2">
                        <User className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-700 animate-pulse" />
                        <p className="text-xs">No registered users found in Firestore database.</p>
                      </div>
                    ) : (
                      allUsers
                        .filter((u) => {
                          const query = userSearchQuery.trim().toLowerCase();
                          if (!query) return true;
                          return (
                            (u.name || "").toLowerCase().includes(query) ||
                            (u.username || "").toLowerCase().includes(query) ||
                            (u.email || "").toLowerCase().includes(query)
                          );
                        })
                        .map((u) => {
                          const banState = getBanStatus(u);
                          return (
                            <div key={u.uid} className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/50 dark:hover:bg-slate-950/20 transition-all">
                              <div className="flex items-center gap-3">
                                {/* Avatar Box */}
                                <div className="relative w-11 h-11 rounded-full p-0.5 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shrink-0">
                                  <img
                                    src={u.photoUrl || "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80"}
                                    alt={u.name}
                                    className="w-full h-full object-cover rounded-full"
                                    onError={(e) => {
                                      (e.target as HTMLImageElement).src = "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80";
                                    }}
                                  />
                                  <div className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-white dark:border-slate-900 ${u.online ? "bg-emerald-500" : "bg-slate-400"}`} />
                                </div>

                                <div className="space-y-0.5">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="text-xs font-bold text-slate-800 dark:text-slate-100">{u.name}</span>
                                    <span className="text-[10px] font-mono bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded text-slate-500">@{u.username}</span>
                                  </div>
                                  <div className="text-[10px] text-slate-400 font-mono">{u.email}</div>
                                  <div className="text-[9px] text-slate-400/70">Joined: {new Date(u.createdAt || Date.now()).toLocaleDateString()}</div>
                                </div>
                              </div>

                              {/* Ban Action and Status Controls */}
                              <div className="flex items-center gap-3 self-end sm:self-auto shrink-0">
                                <div className="text-right">
                                  <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                                    banState.active
                                      ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                      : "bg-rose-500/10 text-rose-600 dark:text-rose-400 animate-pulse"
                                  }`}>
                                    <span className={`w-1.5 h-1.5 rounded-full ${banState.active ? "bg-emerald-500" : "bg-rose-500"}`} />
                                    {banState.label}
                                  </span>
                                </div>

                                {banState.active ? (
                                  <button
                                    onClick={() => {
                                      playSound("click");
                                      setUserToBlock(u);
                                      setCustomBanMinutes("1440"); // Default 1 day
                                    }}
                                    className="px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-[10px] font-bold uppercase tracking-wider transition-all cursor-pointer flex items-center gap-1 shrink-0"
                                  >
                                    <Ban className="w-3.5 h-3.5" />
                                    <span>Block User</span>
                                  </button>
                                ) : (
                                  <button
                                    onClick={() => handleUnblockUser(u.uid)}
                                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-[10px] font-bold uppercase tracking-wider transition-all cursor-pointer flex items-center gap-1 shrink-0"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                    <span>Unblock</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })
                    )}
                  </div>
                </div>

                {/* COLUMN 2: PENDING UNBAN & SUPPORT TICKETS (5 cols) */}
                <div className="lg:col-span-5 space-y-4">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <h3 className="font-display font-black text-lg tracking-tight text-slate-900 dark:text-slate-100 flex items-center gap-2">
                        <ShieldAlert className="w-5 h-5 text-rose-500" /> Support Tickets ({unbanRequests.length})
                      </h3>
                      <p className="text-xs text-slate-400">
                        Admin appeal letters submitted by blocked accounts.
                      </p>
                    </div>
                  </div>

                  {/* Requests Box */}
                  <div className="space-y-3.5">
                    {unbanRequests.length === 0 ? (
                      <div className="p-12 text-center text-slate-400 border border-slate-150 dark:border-slate-800/80 rounded-2xl bg-white dark:bg-slate-900 shadow-sm space-y-2">
                        <HelpCircle className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-700" />
                        <p className="text-xs">All appeal tickets are resolved. Nice job!</p>
                      </div>
                    ) : (
                      unbanRequests.map((req) => (
                        <div key={req.id} className="p-5 border border-rose-500/20 rounded-2xl bg-rose-50/15 dark:bg-rose-950/5 text-slate-900 dark:text-slate-100 flex flex-col gap-3 relative shadow-sm">
                          <div className="absolute top-4 right-4 flex items-center gap-1.5">
                            <span className="text-[8px] font-bold px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-600 dark:text-rose-400 uppercase tracking-wider">Appeal</span>
                          </div>

                          <div className="space-y-1">
                            <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                              From: {req.email}
                            </div>
                            <div className="text-[10px] text-slate-400 font-mono flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {new Date(req.createdAt).toLocaleString()}
                            </div>
                          </div>

                          {/* Message bubble */}
                          <div className="p-3 bg-white dark:bg-slate-950 rounded-xl border border-slate-100 dark:border-slate-900 text-xs italic leading-relaxed text-slate-600 dark:text-slate-300 font-sans">
                            "{req.message}"
                          </div>

                          {/* Action Toolbar */}
                          <div className="flex gap-2.5 self-end">
                            <button
                              onClick={() => handleResolveRequest(req.id, req.email)}
                              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-[10px] font-bold uppercase tracking-wider transition-all cursor-pointer flex items-center gap-1"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Unblock & Approve</span>
                            </button>

                            <button
                              onClick={async () => {
                                playSound("delete");
                                try {
                                  await deleteDoc(doc(db, "unban_requests", req.id));
                                } catch (err) {
                                  console.error("Error deleting request:", err);
                                }
                              }}
                              className="px-3 py-1.5 bg-slate-150 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-[10px] font-bold uppercase tracking-wider transition-all cursor-pointer flex items-center gap-1"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Dismiss</span>
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Dynamic Block Duration Selector Modal */}
        <AnimatePresence>
          {userToBlock && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setUserToBlock(null)}
                className="absolute inset-0 cursor-pointer"
              />
              <motion.div
                initial={{ scale: 0.95, opacity: 0, y: 15 }}
                animate={{ scale: 1, opacity: 1, y: 0 }}
                exit={{ scale: 0.95, opacity: 0, y: 15 }}
                className="relative bg-white dark:bg-slate-900 border border-slate-150 dark:border-slate-800 shadow-2xl rounded-3xl p-6 w-full max-w-sm z-10 space-y-4"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-rose-500/10 flex items-center justify-center text-rose-500">
                    <Ban className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-display font-black text-sm text-slate-900 dark:text-slate-100 uppercase tracking-tight font-sans">
                      Block {userToBlock.name}
                    </h3>
                    <p className="text-[10px] text-slate-400 font-mono">
                      @{userToBlock.username} ({userToBlock.email})
                    </p>
                  </div>
                </div>

                <div className="space-y-3">
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider font-sans">
                    Select Ban Duration
                  </label>
                  <div className="grid grid-cols-2 gap-2 font-sans">
                    <button
                      type="button"
                      onClick={() => { playSound("click"); setCustomBanMinutes("10"); }}
                      className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all ${
                        customBanMinutes === "10"
                          ? "bg-rose-500 text-white border-rose-600"
                          : "bg-slate-50 dark:bg-slate-850 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-100"
                      }`}
                    >
                      10 Minutes
                    </button>
                    <button
                      type="button"
                      onClick={() => { playSound("click"); setCustomBanMinutes("60"); }}
                      className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all ${
                        customBanMinutes === "60"
                          ? "bg-rose-500 text-white border-rose-600"
                          : "bg-slate-50 dark:bg-slate-850 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-100"
                      }`}
                    >
                      1 Hour
                    </button>
                    <button
                      type="button"
                      onClick={() => { playSound("click"); setCustomBanMinutes("1440"); }}
                      className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all ${
                        customBanMinutes === "1440"
                          ? "bg-rose-500 text-white border-rose-600"
                          : "bg-slate-50 dark:bg-slate-850 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-100"
                      }`}
                    >
                      1 Day (Default)
                    </button>
                    <button
                      type="button"
                      onClick={() => { playSound("click"); setCustomBanMinutes("10080"); }}
                      className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all ${
                        customBanMinutes === "10080"
                          ? "bg-rose-500 text-white border-rose-600"
                          : "bg-slate-50 dark:bg-slate-850 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-100"
                      }`}
                    >
                      1 Week
                    </button>
                  </div>

                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 font-sans">
                    <label className="block text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1">
                      Or Enter Custom Minutes
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={customBanMinutes}
                      onChange={(e) => setCustomBanMinutes(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-xl px-3 py-1.5 text-xs text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-rose-500/20"
                      placeholder="e.g. 1440 for 1 day"
                    />
                  </div>
                </div>

                <div className="flex gap-2.5 pt-1 font-sans">
                  <button
                    type="button"
                    onClick={() => setUserToBlock(null)}
                    className="flex-1 px-4 py-2 bg-slate-100 hover:bg-slate-150 dark:bg-slate-850 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold transition-all"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const mins = parseInt(customBanMinutes, 10) || 1440;
                      handleBlockUser(userToBlock.uid, mins * 60 * 1000);
                    }}
                    className="flex-1 px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-black transition-all shadow-md shadow-rose-600/10"
                  >
                    Confirm Ban
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

      </div>
    </div>
  );
}
