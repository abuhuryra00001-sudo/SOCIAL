import React, { useState, useEffect, useRef } from "react";
import Navbar from "./components/Navbar";
import PasscodeModal from "./components/PasscodeModal";
import AdminPanel from "./components/AdminPanel";
import PostCard from "./components/PostCard";
import Slideshow from "./components/Slideshow";
import VerifiedTick from "./components/VerifiedTick";
import StandalonePlayer from "./components/StandalonePlayer";
import Guestbook from "./components/Guestbook";
import { INITIAL_SLIDES } from "./initialData";
import { Post, SlideItem, AdminSettings, UserProfile } from "./types";
import { motion, AnimatePresence } from "motion/react";
import { ArrowLeft, ShieldCheck, ShieldAlert, RefreshCw, HelpCircle, Eye, Heart, Share2, Check, Clock, Sparkles, Award, Columns3, Grid3X3, User as UserIcon, MessageSquare, Users, Wifi, WifiOff, Lock } from "lucide-react";
import { db, auth } from "./firebase";
import { signOut } from "firebase/auth";
import { collection, onSnapshot, doc, setDoc, deleteDoc, updateDoc, increment, arrayUnion, arrayRemove, getDoc, query, orderBy } from "firebase/firestore";
import { playSound, setSoundSilenced } from "./utils/sound";
import AuthModal from "./components/AuthModal";
import ChatSystem from "./components/ChatSystem";
import CommunityDrawer from "./components/CommunityDrawer";
import SettingsScreen from "./components/SettingsScreen";

export default function App() {
  // Admin access states
  const [isAdmin, setIsAdmin] = useState<boolean>(false);
  const [isPasscodeModalOpen, setIsPasscodeModalOpen] = useState(false);

  // View states
  const [currentView, setCurrentView] = useState<"feed" | "settings" | "eighteen_plus">("feed");
  const [isEighteenPlusUnlocked, setIsEighteenPlusUnlocked] = useState<boolean>(() => {
    return localStorage.getItem("social_xx_18_plus_unlocked") === "true";
  });
  const [activeTheme, setActiveTheme] = useState<string>(() => {
    return localStorage.getItem("social_xx_theme") || "theme-neon-indigo";
  });

  // Standalone player query check
  const [standalonePostId, setStandalonePostId] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get("standalone-player") ? params.get("postId") : null;
  });

  // Loading state for premium database sync UX
  const [isLoading, setIsLoading] = useState(true);

  // Theme state
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    const saved = localStorage.getItem("farhan_dark_mode");
    if (saved !== null) return saved === "true";
    return window.matchMedia("(prefers-color-scheme: dark)").matches;
  });

  // Sort state
  const [sortBy, setSortBy] = useState<"newest" | "views" | "likes">("newest");

  // Layout view mode (masonry vs grid)
  const [layoutMode, setLayoutMode] = useState<"masonry" | "grid">("masonry");

  // Real-time synced Firestore states
  const [posts, setPosts] = useState<Post[]>([]);
  const [slides, setSlides] = useState<SlideItem[]>([]);

  // User interactions state (liked post IDs - kept locally so user can see what they liked)
  const [likedPosts, setLikedPosts] = useState<string[]>(() => {
    const saved = localStorage.getItem("farhan_liked_posts");
    return saved ? JSON.parse(saved) : [];
  });

  // Online/Offline State tracking
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);
  const [showConnectedToast, setShowConnectedToast] = useState<boolean>(false);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      setShowConnectedToast(true);
      playSound("success");
    };
    const handleOffline = () => {
      setIsOnline(false);
      playSound("error");
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  // Lock body scroll when offline
  useEffect(() => {
    if (!isOnline) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [isOnline]);

  // Handle connected toast timer
  useEffect(() => {
    if (showConnectedToast) {
      const timer = setTimeout(() => {
        setShowConnectedToast(false);
      }, 4000);
      return () => clearTimeout(timer);
    }
  }, [showConnectedToast]);

  // Search and Category states
  const [searchQuery, setSearchQuery] = useState("");

  // Watch for admin secret unlock code "ab123123" inside search bar
  useEffect(() => {
    if (searchQuery.trim().toLowerCase() === "ab123123") {
      setSearchQuery("");
      setIsAdmin(true);
      playSound("success");
    }
  }, [searchQuery]);

  // Security: Auto-logout after 5 minutes of inactivity when Admin Panel is open
  useEffect(() => {
    if (!isAdmin) return;

    let timeoutId: NodeJS.Timeout;

    const autoLogout = () => {
      setIsAdmin(false);
      playSound("error");
    };

    const resetTimer = () => {
      if (timeoutId) clearTimeout(timeoutId);
      timeoutId = setTimeout(autoLogout, 5 * 60 * 1000); // 5 minutes
    };

    // Initialize timer
    resetTimer();

    // Reset timer on user interaction
    const activityEvents = ["mousedown", "mousemove", "keypress", "scroll", "touchstart"];
    activityEvents.forEach((event) => {
      window.addEventListener(event, resetTimer);
    });

    return () => {
      if (timeoutId) clearTimeout(timeoutId);
      activityEvents.forEach((event) => {
        window.removeEventListener(event, resetTimer);
      });
    };
  }, [isAdmin]);
  const [showHashtags, setShowHashtags] = useState(false);
  const [currentUserProfile, setCurrentUserProfile] = useState<UserProfile | null>(null);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);

  // Community Drawer States (For Mobile Sticky Actions)
  const [isCommunityDrawerOpen, setIsCommunityDrawerOpen] = useState(false);
  const [communityDrawerActiveTab, setCommunityDrawerActiveTab] = useState<"guestbook" | "chat" | "online">("guestbook");

  // Listen to Auth State changes in real-time
  useEffect(() => {
    let unsubSnapshot: (() => void) | null = null;

    const unsubscribe = auth.onAuthStateChanged(async (firebaseUser) => {
      // Unsubscribe from previous snapshot if any
      if (unsubSnapshot) {
        unsubSnapshot();
        unsubSnapshot = null;
      }

      if (firebaseUser) {
        try {
          const userRef = doc(db, "users", firebaseUser.uid);
          const userSnap = await getDoc(userRef);
          
          if (!userSnap.exists()) {
            const fallback: UserProfile = {
              uid: firebaseUser.uid,
              email: firebaseUser.email || "",
              username: firebaseUser.email?.split("@")[0] || "user",
              name: firebaseUser.displayName || "User",
              photoUrl: "",
              online: true,
              lastSeen: Date.now(),
              createdAt: Date.now()
            };
            await setDoc(userRef, fallback);
            setCurrentUserProfile(fallback);
          } else {
            await updateDoc(userRef, {
              online: true,
              lastSeen: Date.now()
            });
          }

          // Subscribe to real-time changes of the user profile document
          unsubSnapshot = onSnapshot(userRef, (docSnap) => {
            if (docSnap.exists()) {
              const profile = docSnap.data() as UserProfile;
              setCurrentUserProfile(profile);
            }
          }, (err) => {
            console.error("Error in user document real-time snapshot:", err);
          });

        } catch (err) {
          console.error("Error loading user profile:", err);
        }
      } else {
        setCurrentUserProfile(null);
      }
    });

    return () => {
      unsubscribe();
      if (unsubSnapshot) unsubSnapshot();
    };
  }, []);

  // Automatically open login/signup on first load of the website if guest & not skipped
  useEffect(() => {
    const timer = setTimeout(() => {
      const skipped = sessionStorage.getItem("farhan_auth_skipped") === "true";
      if (!auth.currentUser && !skipped) {
        setIsAuthModalOpen(true);
      }
    }, 1500);
    return () => clearTimeout(timer);
  }, []);

  // Update online status to offline when user closes the window or logs out
  useEffect(() => {
    const handleUnload = () => {
      if (currentUserProfile) {
        const userRef = doc(db, "users", currentUserProfile.uid);
        updateDoc(userRef, { online: false }).catch(console.error);
      }
    };
    window.addEventListener("beforeunload", handleUnload);
    return () => {
      window.removeEventListener("beforeunload", handleUnload);
      handleUnload();
    };
  }, [currentUserProfile]);
  const [selectedCategory, setSelectedCategory] = useState<"all" | "video" | "image" | "text" | "voice" | "liked">("all");

  // Website Share feedback state
  const [websiteCopied, setWebsiteCopied] = useState(false);

  // Real-time Admin Settings state & sync
  const [adminSettings, setAdminSettings] = useState<AdminSettings>({
    adminName: "huryra",
    adminPhotoUrl: "/src/assets/images/admin_profile_1782843481496.jpg",
    tickStyle: "neon",
    appName: "Social xx",
    appFont: "sans",
    appStyle: "cyber",
    appLogo: "Sparkles",
    appLogoUrl: "",
    blockedUntil: {},
  });
  const [showAdminProfileModal, setShowAdminProfileModal] = useState(false);
  const [zoomProfilePhoto, setZoomProfilePhoto] = useState(false);

  useEffect(() => {
    const unsubscribe = onSnapshot(
      doc(db, "settings", "admin"),
      (docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data();
          setAdminSettings({
            adminName: data.adminName || "huryra",
            adminPhotoUrl: data.adminPhotoUrl || "/src/assets/images/admin_profile_1782843481496.jpg",
            tickStyle: data.tickStyle || "classic",
            appName: data.appName || "Social xx",
            appFont: data.appFont || "sans",
            appStyle: data.appStyle || "cyber",
            appLogo: data.appLogo || "Sparkles",
            appLogoUrl: data.appLogoUrl || "",
            blockedUntil: data.blockedUntil || {},
          });
        } else {
          // Auto-seed default settings
          setDoc(doc(db, "settings", "admin"), {
            adminName: "huryra",
            adminPhotoUrl: "/src/assets/images/admin_profile_1782843481496.jpg",
            tickStyle: "neon",
            appName: "Social xx",
            appFont: "sans",
            appStyle: "cyber",
            appLogo: "Sparkles",
            appLogoUrl: "",
            blockedUntil: {},
          }).catch(console.error);
        }
      },
      (error) => {
        console.error("Firestore settings sync error:", error);
      }
    );
    return unsubscribe;
  }, []);

  const handleUpdateAdminSettings = async (newSettings: AdminSettings) => {
    try {
      const settingsRef = doc(db, "settings", "admin");
      await setDoc(settingsRef, newSettings);
      playSound("success");
    } catch (err) {
      console.error("Error saving admin settings to firestore:", err);
      playSound("error");
      throw err;
    }
  };

  // Synchronize admin styling theme with active theme class
  useEffect(() => {
    if (adminSettings.appStyle) {
      let mappedTheme = "theme-neon-indigo";
      if (adminSettings.appStyle === "sunset") {
        mappedTheme = "theme-sunset-rose";
      } else if (adminSettings.appStyle === "gold") {
        mappedTheme = "theme-cyberpunk-gold";
      } else if (adminSettings.appStyle === "emerald") {
        mappedTheme = "theme-emerald-mint";
      } else if (adminSettings.appStyle === "solid") {
        mappedTheme = "theme-classic-dark";
      }
      setActiveTheme(mappedTheme);
      localStorage.setItem("social_xx_theme", mappedTheme);
    }
  }, [adminSettings.appStyle]);

  // Live feature block states and automatic unlock countdown ticker
  const [blockedFeatureInfo, setBlockedFeatureInfo] = useState<{ id: string; label: string; unlockTime: number } | null>(null);
  const [globalTick, setGlobalTick] = useState(Date.now());

  useEffect(() => {
    const interval = setInterval(() => {
      setGlobalTick(Date.now());
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  // Real-time synchronization for messages and guestbook at App level
  const [dbMessages, setDbMessages] = useState<any[]>([]);
  const [dbGuestbook, setDbGuestbook] = useState<any[]>([]);
  const initialLoadTime = useRef(Date.now());
  const beepOnOpenTriggered = useRef(false);

  useEffect(() => {
    const q = query(collection(db, "messages"), orderBy("createdAt", "asc"));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const list: any[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        list.push({
          id: docSnap.id,
          senderId: data.senderId || "",
          senderName: data.senderName || "",
          text: data.text || "",
          createdAt: data.createdAt || 0,
        });
      });
      setDbMessages(list);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    const q = query(collection(db, "guestbook"), orderBy("createdAt", "desc"));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const list: any[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        list.push({
          id: docSnap.id,
          name: data.name || "Anonymous",
          message: data.message || "",
          createdAt: data.createdAt || 0,
        });
      });
      setDbGuestbook(list);
    });
    return unsubscribe;
  }, []);

  // 2-second Beep triggers: 
  // 1. When app is opened and unread messages from anyone are present
  useEffect(() => {
    if (dbMessages.length > 0 && currentUserProfile && !beepOnOpenTriggered.current) {
      const currentUserId = currentUserProfile.uid;
      const lastSeenChat = Number(localStorage.getItem(`last_seen_chat_${currentUserId}`)) || 0;
      const unreadMsgs = dbMessages.filter(
        (m) => m.senderId !== currentUserId && (m.createdAt || 0) > lastSeenChat
      );
      if (unreadMsgs.length > 0) {
        playSound("message_beep");
      }
      beepOnOpenTriggered.current = true;
    }
  }, [dbMessages, currentUserProfile]);

  // 2. When a new message arrives from someone else while the app is active
  useEffect(() => {
    if (dbMessages.length === 0) return;
    const latestMsg = dbMessages[dbMessages.length - 1];
    if (latestMsg && latestMsg.senderId !== (currentUserProfile?.uid || "")) {
      if (latestMsg.createdAt > initialLoadTime.current) {
        playSound("message_beep");
      }
    }
  }, [dbMessages, currentUserProfile]);

  // Compute unread counts and notifications
  const [unreadCategoryCounts, setUnreadCategoryCounts] = useState<Record<string, number>>({
    video: 0,
    image: 0,
    text: 0,
    voice: 0,
  });
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const [unreadGuestbookCount, setUnreadGuestbookCount] = useState(0);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [unreadNotificationsCount, setUnreadNotificationsCount] = useState(0);

  useEffect(() => {
    const currentUserId = currentUserProfile?.uid || "";

    // 1. Chat messages unread count
    const lastSeenChat = Number(localStorage.getItem(`last_seen_chat_${currentUserId}`)) || 0;
    const unreadMsgs = dbMessages.filter(
      (m) => m.senderId !== currentUserId && (m.createdAt || 0) > lastSeenChat
    ).length;
    setUnreadChatCount(unreadMsgs);

    // 2. Guestbook unread count
    const lastSeenGuestbook = Number(localStorage.getItem(`last_seen_guestbook_${currentUserId}`)) || 0;
    const unreadSigs = dbGuestbook.filter(
      (m) => (m.createdAt || 0) > lastSeenGuestbook
    ).length;
    setUnreadGuestbookCount(unreadSigs);

    // 3. Category unread counts
    const counts: Record<string, number> = { video: 0, image: 0, text: 0, voice: 0 };
    ["video", "image", "text", "voice"].forEach((cat) => {
      const lastSeen = Number(localStorage.getItem(`last_seen_category_${cat}_${currentUserId}`)) || 0;
      const unread = posts.filter(
        (p) => p.category === cat && (p.createdAt || 0) > lastSeen
      ).length;
      counts[cat] = unread;
    });
    setUnreadCategoryCounts(counts);

    // 4. Generate master Activity Log
    const list: any[] = [];
    posts.forEach((post) => {
      list.push({
        id: `post_${post.id}`,
        type: "post",
        title: "New Post Published",
        message: `Admin uploaded a new ${post.category}: "${post.title}"`,
        time: post.createdAt || Date.now(),
      });
    });

    dbGuestbook.forEach((msg) => {
      list.push({
        id: `guestbook_${msg.id}`,
        type: "guestbook",
        title: "New Guestbook entry",
        message: `"${msg.name}" wrote on the Sign Board!`,
        time: msg.createdAt || Date.now(),
      });
    });

    dbMessages.forEach((msg) => {
      if (msg.senderId !== currentUserId) {
        list.push({
          id: `msg_${msg.id}`,
          type: "message",
          title: "New Fan Chat",
          message: `${msg.senderName}: "${msg.text}"`,
          time: msg.createdAt || Date.now(),
        });
      }
    });

    list.sort((a, b) => b.time - a.time);
    const latestNotifications = list.slice(0, 35);

    const savedReadStr = localStorage.getItem(`read_notifications_${currentUserId}`) || "[]";
    let readIds: string[] = [];
    try {
      readIds = JSON.parse(savedReadStr);
    } catch {
      readIds = [];
    }
    const unreadNotif = latestNotifications.filter((n) => !readIds.includes(n.id)).length;

    setNotifications(latestNotifications);
    setUnreadNotificationsCount(unreadNotif);
  }, [dbMessages, dbGuestbook, posts, currentUserProfile, globalTick]);

  // Reset category unread count when clicking standard category pills
  useEffect(() => {
    const currentUserId = currentUserProfile?.uid || "";
    if (selectedCategory && selectedCategory !== "all" && selectedCategory !== "liked") {
      localStorage.setItem(`last_seen_category_${selectedCategory}_${currentUserId}`, String(Date.now()));
      setGlobalTick(Date.now());
    }
  }, [selectedCategory, currentUserProfile]);

  // Reset unread counters on drawer viewing
  useEffect(() => {
    const currentUserId = currentUserProfile?.uid || "";
    if (isCommunityDrawerOpen) {
      if (communityDrawerActiveTab === "chat") {
        localStorage.setItem(`last_seen_chat_${currentUserId}`, String(Date.now()));
        setGlobalTick(Date.now());
      } else if (communityDrawerActiveTab === "guestbook") {
        localStorage.setItem(`last_seen_guestbook_${currentUserId}`, String(Date.now()));
        setGlobalTick(Date.now());
      }
    }
  }, [isCommunityDrawerOpen, communityDrawerActiveTab, currentUserProfile]);

  const handleMarkAllNotificationsRead = () => {
    const currentUserId = currentUserProfile?.uid || "";
    const allIds = notifications.map((n) => n.id);
    localStorage.setItem(`read_notifications_${currentUserId}`, JSON.stringify(allIds));
    setUnreadNotificationsCount(0);
    setGlobalTick(Date.now());
    playSound("success");
  };

  const handleNotificationClick = (notificationId: string) => {
    const currentUserId = currentUserProfile?.uid || "";
    const savedReadStr = localStorage.getItem(`read_notifications_${currentUserId}`) || "[]";
    let readIds: string[] = [];
    try {
      readIds = JSON.parse(savedReadStr);
    } catch {
      readIds = [];
    }
    if (!readIds.includes(notificationId)) {
      readIds.push(notificationId);
      localStorage.setItem(`read_notifications_${currentUserId}`, JSON.stringify(readIds));
    }
    const clickedNotif = notifications.find((n) => n.id === notificationId);
    if (clickedNotif) {
      if (clickedNotif.type === "post") {
        const postNotif = posts.find((p) => `post_${p.id}` === notificationId);
        if (postNotif) {
          setSelectedCategory(postNotif.category as any);
          setCurrentView("feed");
        }
      } else if (clickedNotif.type === "guestbook") {
        setCommunityDrawerActiveTab("guestbook");
        setIsCommunityDrawerOpen(true);
      } else if (clickedNotif.type === "message") {
        setCommunityDrawerActiveTab("chat");
        setIsCommunityDrawerOpen(true);
      }
    }
    setGlobalTick(Date.now());
    playSound("click");
  };

  const isFeatureBlocked = (featureId: string) => {
    const blockedUntil = adminSettings.blockedUntil?.[featureId] || 0;
    return blockedUntil > Date.now();
  };

  const checkFeatureBlock = (featureId: string, label: string) => {
    const blockedUntil = adminSettings.blockedUntil?.[featureId] || 0;
    if (blockedUntil > Date.now()) {
      playSound("error");
      setBlockedFeatureInfo({
        id: featureId,
        label,
        unlockTime: blockedUntil,
      });
      return true; // Is blocked
    }
    return false; // Not blocked
  };

  const getRemainingTimeStr = (unlockTime: number) => {
    const diff = unlockTime - globalTick;
    if (diff <= 0) return "Unlocked";
    
    const secs = Math.floor(diff / 1000) % 60;
    const mins = Math.floor(diff / (1000 * 60)) % 60;
    const hours = Math.floor(diff / (1000 * 60 * 60)) % 24;
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    
    const parts = [];
    if (days > 0) parts.push(`${days}d`);
    if (hours > 0) parts.push(`${hours}h`);
    if (mins > 0) parts.push(`${mins}m`);
    parts.push(`${secs}s`);
    
    return parts.join(" ");
  };

  const handleSetCurrentView = (view: "feed" | "settings" | "eighteen_plus") => {
    if (view === "eighteen_plus" && !isAdmin) {
      if (checkFeatureBlock("eighteen_plus", "18+ Live Adults Section")) {
        return;
      }
    }
    setCurrentView(view);
  };

  // Synchronize active theme with body class list
  useEffect(() => {
    const themeClasses = [
      "theme-neon-indigo",
      "theme-classic-dark",
      "theme-emerald-mint",
      "theme-sunset-rose",
      "theme-cyberpunk-gold"
    ];
    themeClasses.forEach((t) => document.body.classList.remove(t));
    document.body.classList.add(activeTheme);
  }, [activeTheme]);

  // Security redirect if 18+ section is accessed while locked or blocked
  useEffect(() => {
    if (currentView === "eighteen_plus") {
      if (!isEighteenPlusUnlocked) {
        setCurrentView("feed");
      } else if (!isAdmin && isFeatureBlocked("eighteen_plus")) {
        setCurrentView("feed");
        checkFeatureBlock("eighteen_plus", "18+ Live Adults Section");
      }
    }
  }, [currentView, isEighteenPlusUnlocked, adminSettings.blockedUntil, isAdmin]);

  // Synchronize sound engine silence with block list settings
  useEffect(() => {
    const isSfxBlocked = !isAdmin && isFeatureBlocked("soundboard_effects");
    setSoundSilenced(isSfxBlocked);
  }, [adminSettings.blockedUntil, isAdmin]);

  // Apply dark mode class to root HTML
  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
    localStorage.setItem("farhan_dark_mode", String(darkMode));
  }, [darkMode]);

  // Real-time Firestore synchronizer for Publications (posts)
  useEffect(() => {
    const unsubscribe = onSnapshot(
      collection(db, "posts"),
      (snapshot) => {
        const fetchedPosts: Post[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          fetchedPosts.push({
            id: docSnap.id,
            title: data.title || "",
            url: data.url || "",
            embedUrl: data.embedUrl || "",
            aspectRatio: data.aspectRatio,
            category: data.category || "video",
            views: data.views || 0,
            likes: data.likes || 0,
            shares: data.shares || 0,
            comments: data.comments || [],
            createdAt: data.createdAt || Date.now(),
            hashtags: data.hashtags || [],
            isEighteenPlus: data.isEighteenPlus || false,
            isHidden: data.isHidden || false,
            premiereTime: data.premiereTime || undefined,
          });
        });
        // Sort descending chronological order by default so newest are strictly first (No. 1 position)
        fetchedPosts.sort((a, b) => b.createdAt - a.createdAt);
        setPosts(fetchedPosts);
        setIsLoading(false);
      },
      (error) => {
        console.error("Firestore loading error:", error);
        setIsLoading(false);
      }
    );
    return unsubscribe;
  }, []);

  // Real-time Firestore synchronizer for Slideshow (auto-seeds defaults if empty)
  useEffect(() => {
    const unsubscribe = onSnapshot(
      collection(db, "slides"),
      (snapshot) => {
        if (snapshot.empty) {
          // Auto-seed initial slide banners so client layout is immediately stunning
          INITIAL_SLIDES.forEach(async (slide) => {
            await setDoc(doc(db, "slides", slide.id), {
              title: slide.title,
              url: slide.url,
            }).catch(console.error);
          });
        } else {
          const fetchedSlides: SlideItem[] = [];
          snapshot.forEach((docSnap) => {
            const data = docSnap.data();
            fetchedSlides.push({
              id: docSnap.id,
              url: data.url || "",
              title: data.title || "",
            });
          });
          setSlides(fetchedSlides);
        }
      },
      (error) => {
        console.error("Firestore slideshow error:", error);
      }
    );
    return unsubscribe;
  }, []);

  // Save Liked list in localStorage
  useEffect(() => {
    localStorage.setItem("farhan_liked_posts", JSON.stringify(likedPosts));
  }, [likedPosts]);

  // Save scroll position when on public feed
  useEffect(() => {
    if (standalonePostId) return; // Do not overwrite with standalone player's scroll

    let timeoutId: any;
    const handleScroll = () => {
      // Debounce slightly to avoid excessive write operations to localStorage
      clearTimeout(timeoutId);
      timeoutId = setTimeout(() => {
        localStorage.setItem("farhan_scroll_position", String(window.scrollY));
      }, 100);
    };

    window.addEventListener("scroll", handleScroll);
    return () => {
      window.removeEventListener("scroll", handleScroll);
      clearTimeout(timeoutId);
    };
  }, [standalonePostId]);

  // Restore scroll position when exiting standalone player or on load
  useEffect(() => {
    if (!standalonePostId && !isLoading && posts.length > 0) {
      // Small timeout to let the DOM settle and render masonry layout completely
      const timer = setTimeout(() => {
        try {
          const savedScrollY = localStorage.getItem("farhan_scroll_position");
          if (savedScrollY) {
            const scrollY = parseInt(savedScrollY, 10);
            if (!isNaN(scrollY) && scrollY > 0) {
              window.scrollTo({
                top: scrollY,
                behavior: "instant" as ScrollBehavior
              });
            }
          }
        } catch (e) {
          console.error("Failed to restore scroll position:", e);
        }
      }, 150);

      return () => clearTimeout(timer);
    }
  }, [standalonePostId, isLoading, posts.length]);

  // Handle Likes toggle (syncs with Firestore atomically)
  const handleLike = async (postId: string) => {
    if (!currentUserProfile) {
      setIsAuthModalOpen(true);
      return;
    }
    const alreadyLiked = likedPosts.includes(postId);
    const change = alreadyLiked ? -1 : 1;
    
    // Update local liked collection
    const updatedLiked = alreadyLiked
      ? likedPosts.filter((id) => id !== postId)
      : [...likedPosts, postId];
    setLikedPosts(updatedLiked);

    try {
      const postRef = doc(db, "posts", postId);
      await updateDoc(postRef, {
        likes: increment(change)
      });
    } catch (err) {
      console.error("Error liking post on firestore:", err);
    }
  };

  // Handle adding comment to post in Firestore
  const handleAddComment = async (postId: string, comment: string) => {
    if (!currentUserProfile) {
      setIsAuthModalOpen(true);
      return;
    }
    try {
      const postRef = doc(db, "posts", postId);
      await updateDoc(postRef, {
        comments: arrayUnion(comment)
      });
    } catch (err) {
      console.error("Error committing message on firestore:", err);
    }
  };

  // Handle deleting comment from Firestore (e.g. voice comment by admin)
  const handleDeleteComment = async (postId: string, comment: string) => {
    try {
      const postRef = doc(db, "posts", postId);
      await updateDoc(postRef, {
        comments: arrayRemove(comment)
      });
    } catch (err) {
      console.error("Error deleting comment from Firestore:", err);
    }
  };

  // Handle incrementing views dynamically when a post is viewed or played
  const handleView = async (postId: string) => {
    try {
      const postRef = doc(db, "posts", postId);
      await updateDoc(postRef, {
        views: increment(1)
      });
    } catch (err) {
      console.error("Error logging traffic view count:", err);
    }
  };

  // Handle incrementing shares dynamically
  const handleShare = async (postId: string) => {
    if (!currentUserProfile) {
      setIsAuthModalOpen(true);
      return;
    }
    try {
      const postRef = doc(db, "posts", postId);
      await updateDoc(postRef, {
        shares: increment(1)
      });
    } catch (err) {
      console.error("Error logging share count:", err);
    }
  };

  // Admin add post (creates new document in Firestore)
  const handleAddPost = async (newPostData: {
    title: string;
    category: "video" | "image" | "text" | "voice";
    url?: string;
    embedUrl?: string;
    aspectRatio?: "16:9" | "9:16";
    hashtags?: string[];
    isEighteenPlus?: boolean;
    isHidden?: boolean;
    premiereTime?: number;
  }) => {
    try {
      const newId = `post_${Date.now()}`;
      await setDoc(doc(db, "posts", newId), {
        title: newPostData.title,
        category: newPostData.category,
        url: newPostData.url || "",
        embedUrl: newPostData.embedUrl || "",
        aspectRatio: newPostData.aspectRatio || "16:9",
        views: 0,
        likes: 0,
        shares: 0,
        comments: [],
        createdAt: Date.now(), // Newly uploaded posts get the absolute latest timestamp, rendering at No.1
        hashtags: newPostData.hashtags || [],
        isEighteenPlus: !!newPostData.isEighteenPlus,
        isHidden: !!newPostData.isHidden,
        premiereTime: newPostData.premiereTime || null,
      });
    } catch (err) {
      console.error("Error adding publication to Firestore:", err);
    }
  };

  // Admin delete post from Firestore
  const handleDeletePost = async (id: string) => {
    try {
      await deleteDoc(doc(db, "posts", id));
    } catch (err) {
      console.error("Error deleting publication:", err);
    }
  };

  // Admin add slideshow slide in Firestore
  const handleAddSlide = async (newSlideData: Omit<SlideItem, "id">) => {
    try {
      const newId = `slide_${Date.now()}`;
      await setDoc(doc(db, "slides", newId), {
        title: newSlideData.title,
        url: newSlideData.url,
      });
    } catch (err) {
      console.error("Error adding slide to Firestore:", err);
    }
  };

  // Admin delete slideshow slide
  const handleDeleteSlide = async (id: string) => {
    try {
      await deleteDoc(doc(db, "slides", id));
    } catch (err) {
      console.error("Error deleting slide from Firestore:", err);
    }
  };

  // Admin passcode submission handler
  const handleAdminPasscodeSubmit = (passcode: string): boolean => {
    const correctPassword = "ab123123";
    if (passcode === correctPassword) {
      setIsAdmin(true);
      return true;
    }
    return false;
  };

  // Logout admin
  const handleLogoutAdmin = () => {
    setIsAdmin(false);
  };

  // Global Website Share trigger
  const handleShareWebsite = () => {
    const siteUrl = window.location.origin;
    const siteText = "Visit Social xx - Explore premium cinematic videography, portrait visuals and live updates!";
    
    if (navigator.share) {
      navigator.share({
        title: "Social xx",
        text: siteText,
        url: siteUrl,
      }).catch(() => {
        navigator.clipboard.writeText(siteUrl);
        setWebsiteCopied(true);
        setTimeout(() => setWebsiteCopied(false), 2000);
      });
    } else {
      navigator.clipboard.writeText(siteUrl);
      setWebsiteCopied(true);
      setTimeout(() => setWebsiteCopied(false), 2000);
    }
  };

  // Filters posts by active filters and search queries
  const filteredPosts = posts.filter((post) => {
    // Hide posts that are marked hidden by admin, unless the current user is admin
    if (post.isHidden && !isAdmin) return false;

    // Restrict access by view mode
    const isEighteenPlusView = currentView === "eighteen_plus";
    if (isEighteenPlusView) {
      if (!post.isEighteenPlus) return false;
    } else {
      if (post.isEighteenPlus) return false;
    }

    const matchesCategory =
      selectedCategory === "all" ||
      (selectedCategory === "liked" ? likedPosts.includes(post.id) : post.category === selectedCategory);

    const query = searchQuery.trim().toLowerCase();
    if (!query) return matchesCategory;

    // Check if query starts with '#' for strict hashtag search
    const isHashtagSearch = query.startsWith("#");
    const cleanQuery = isHashtagSearch ? query.slice(1) : query;

    if (isHashtagSearch) {
      // Return true if post has this hashtag (partial or exact)
      const hasTag = post.hashtags && post.hashtags.some((tag) => tag.toLowerCase().includes(cleanQuery));
      return matchesCategory && hasTag;
    }

    // Otherwise, normal search: check in title, category, and hashtags!
    const titleMatch = post.title.toLowerCase().includes(query);
    const categoryMatch = post.category.toLowerCase().includes(query);
    const hashtagMatch = post.hashtags && post.hashtags.some((tag) => tag.toLowerCase().includes(cleanQuery));

    return matchesCategory && (titleMatch || categoryMatch || hashtagMatch);
  });

  // Sort the filtered posts according to selected option
  const sortedAndFilteredPosts = [...filteredPosts].sort((a, b) => {
    if (sortBy === "views") {
      return b.views - a.views;
    }
    if (sortBy === "likes") {
      return b.likes - a.likes;
    }
    // Default to newest first
    return b.createdAt - a.createdAt;
  });

  // Dynamically calculate trending hashtags with occurrences
  const trendingHashtags = React.useMemo(() => {
    const counts: Record<string, number> = {};
    posts.forEach((post) => {
      if (post.hashtags) {
        post.hashtags.forEach((tag) => {
          const cleanTag = tag.trim().toLowerCase();
          if (cleanTag) {
            counts[cleanTag] = (counts[cleanTag] || 0) + 1;
          }
        });
      }
    });
    // Sort by count descending, limit to top 15
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .map(([tag, count]) => ({ tag, count }))
      .slice(0, 15);
  }, [posts]);

  if (standalonePostId) {
    return (
      <StandalonePlayer
        postId={standalonePostId}
        onClose={() => {
          playSound("click");
          const url = new URL(window.location.href);
          url.searchParams.delete("standalone-player");
          url.searchParams.delete("postId");
          window.history.pushState({}, "", url.toString());
          setStandalonePostId(null);
        }}
        adminSettings={adminSettings}
        isAdmin={isAdmin}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors duration-300">
      
      {/* Interactive Navigation */}
      <Navbar
        darkMode={darkMode}
        toggleDarkMode={() => setDarkMode(!darkMode)}
        onAdminClick={() => setIsPasscodeModalOpen(true)}
        isAdmin={isAdmin}
        onLogout={handleLogoutAdmin}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        selectedCategory={selectedCategory}
        setSelectedCategory={setSelectedCategory}
        onSearchFocus={() => setShowHashtags(true)}
        currentUserProfile={currentUserProfile}
        onAuthClick={() => {
          playSound("click");
          setIsAuthModalOpen(true);
        }}
        currentView={currentView}
        setCurrentView={handleSetCurrentView}
        isEighteenPlusUnlocked={isEighteenPlusUnlocked}
        adminSettings={adminSettings}
        unreadCategoryCounts={unreadCategoryCounts}
        notifications={notifications}
        unreadNotificationsCount={unreadNotificationsCount}
        onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
        onNotificationClick={handleNotificationClick}
      />

      <main className="pb-24">
        <AnimatePresence mode="wait">
          {isAdmin ? (
            /* Admin Layout Module - FULL SCREEN OVERLAY */
            <motion.div
              key="admin-workspace"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              transition={{ duration: 0.25 }}
              className="fixed inset-0 z-50 bg-slate-50 dark:bg-slate-950 overflow-y-auto p-4 sm:p-8 flex flex-col"
            >
              <div className="max-w-7xl w-full mx-auto flex-1 flex flex-col space-y-6">
                {/* Back to Client Mode floating bar */}
                <div className="bg-indigo-600 text-white py-3.5 px-4 sm:px-6 shadow-md flex items-center justify-between sm:rounded-2xl shrink-0">
                  <div className="flex items-center gap-2.5">
                    <div className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
                    <span className="font-display font-bold text-sm sm:text-base flex items-center gap-1.5">
                      <ShieldCheck className="w-5 h-5 text-indigo-300" />
                      Admin Control Mode Active (Full Screen)
                    </span>
                  </div>
                  <button
                    id="admin-to-feed-btn"
                    onClick={() => {
                      playSound("click");
                      setIsAdmin(false);
                    }}
                    className="px-4.5 py-2 bg-gradient-to-r from-indigo-500 via-purple-600 to-pink-500 hover:from-indigo-600 hover:via-purple-700 hover:to-pink-600 text-white rounded-xl text-xs font-black tracking-wider uppercase transition-all duration-300 flex items-center gap-2 cursor-pointer border border-transparent hover:border-white/50 hover:shadow-[0_0_20px_rgba(168,85,247,0.85)] active:scale-95"
                  >
                    <ArrowLeft className="w-3.5 h-3.5 animate-pulse" />
                    <span>Exit Admin Panel</span>
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto w-full">
                  <AdminPanel
                    posts={posts}
                    onAddPost={(p) => {
                      playSound("success");
                      handleAddPost(p);
                    }}
                    onDeletePost={(id) => {
                      playSound("delete");
                      handleDeletePost(id);
                    }}
                    onDeleteComment={(pId, comment) => {
                      playSound("delete");
                      handleDeleteComment(pId, comment);
                    }}
                    slides={slides}
                    onAddSlide={(s) => {
                      playSound("success");
                      handleAddSlide(s);
                    }}
                    onDeleteSlide={(id) => {
                      playSound("delete");
                      handleDeleteSlide(id);
                    }}
                    adminSettings={adminSettings}
                    onUpdateAdminSettings={handleUpdateAdminSettings}
                  />
                </div>
              </div>
            </motion.div>
          ) : currentView === "settings" ? (
            /* Settings View Module - FULL SCREEN OVERLAY */
            <motion.div
              key="settings-view"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              transition={{ duration: 0.25 }}
              className="fixed inset-0 z-50 bg-slate-50 dark:bg-slate-950 overflow-y-auto p-4 sm:p-8 flex flex-col"
            >
              <div className="max-w-4xl w-full mx-auto flex-1 flex flex-col space-y-6">
                {/* Back bar */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 py-3.5 px-4 sm:px-6 shadow-sm flex items-center justify-between sm:rounded-2xl shrink-0">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-indigo-500 animate-pulse" />
                    <span className="font-display font-bold text-sm sm:text-base text-slate-800 dark:text-slate-100">
                      System Configuration & Theme Customizer (Full Screen)
                    </span>
                  </div>
                  <button
                    onClick={() => {
                      playSound("click");
                      setCurrentView("feed");
                    }}
                    className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold tracking-wider uppercase transition-all flex items-center gap-1.5 cursor-pointer border-none"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Back to Feed
                  </button>
                </div>

                <div className="flex-1 bg-white dark:bg-slate-900 border border-slate-150 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-xl overflow-y-auto">
                  <SettingsScreen
                    activeTheme={activeTheme}
                    setActiveTheme={(theme) => {
                      setActiveTheme(theme);
                      localStorage.setItem("social_xx_theme", theme);
                    }}
                    isEighteenPlusUnlocked={isEighteenPlusUnlocked}
                    setIsEighteenPlusUnlocked={(unlocked) => {
                      setIsEighteenPlusUnlocked(unlocked);
                      localStorage.setItem("social_xx_18_plus_unlocked", String(unlocked));
                    }}
                    onBack={() => setCurrentView("feed")}
                  />
                </div>
              </div>
            </motion.div>
          ) : (
            /* Public Grid Feed Module */
            <motion.div
              key={currentView}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-8 sm:mt-12"
            >
              {/* 18+ Restricted Adult Publication Zone banner */}
              {currentView === "eighteen_plus" && (
                <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-rose-950 via-purple-950 to-pink-950 border border-rose-500/30 p-6 sm:p-8 mb-10 text-center sm:text-left shadow-lg shadow-rose-500/10">
                  <div className="absolute right-0 top-0 -mt-8 -mr-8 w-64 h-64 rounded-full bg-rose-500/10 blur-3xl pointer-events-none" />
                  <div className="relative z-10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6">
                    <div className="space-y-2">
                      <div className="inline-flex items-center gap-2 px-3 py-1 bg-rose-500 text-white rounded-full text-[10px] font-black tracking-widest uppercase">
                        <span>Restricted 18+ Curation</span>
                      </div>
                      <h2 className="font-display font-black text-2xl sm:text-3xl text-rose-400 tracking-tight">
                        Locked Curation Feed
                      </h2>
                      <p className="text-slate-300 text-sm max-w-xl leading-relaxed">
                        Welcome to the secure adult publication zone. This feed compiles premium posts curated by <strong>{adminSettings.adminName || "huryra"}</strong>. All features, categories, and controls are fully active.
                      </p>
                    </div>
                    <button
                      onClick={() => {
                        playSound("click");
                        setCurrentView("feed");
                      }}
                      className="px-5 py-2.5 bg-rose-600 hover:bg-rose-500 text-white font-bold rounded-2xl text-xs tracking-wider uppercase transition-all shrink-0 cursor-pointer shadow-md self-center sm:self-auto"
                    >
                      Return Home
                    </button>
                  </div>
                </div>
              )}

              {/* Slideshow Display Header */}
              {currentView !== "eighteen_plus" && slides.length > 0 && (
                <div className="mb-10">
                  <Slideshow slides={slides} />
                </div>
              )}

              {/* Dynamic Trending Hashtags Cloud */}
              {(showHashtags || searchQuery) && trendingHashtags.length > 0 && (
                <div className="mb-8 p-4 bg-white/45 dark:bg-slate-900/35 backdrop-blur-md rounded-2xl border border-slate-150/40 dark:border-slate-800/80">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 shrink-0 flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-pulse" />
                      Popular Tags:
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      {trendingHashtags.map(({ tag, count }) => {
                        const isActive = searchQuery.trim().toLowerCase() === `#${tag}`;
                        return (
                          <button
                            key={tag}
                            onClick={() => {
                              playSound("click");
                              if (isActive) {
                                setSearchQuery("");
                              } else {
                                setSearchQuery(`#${tag}`);
                              }
                            }}
                            className={`px-3 py-1 rounded-xl text-xs font-semibold tracking-wide transition-all cursor-pointer flex items-center gap-1.5 ${
                              isActive
                                ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/10 font-bold"
                                : "bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/30 hover:text-indigo-600 dark:hover:text-indigo-400"
                            }`}
                          >
                            <span>#{tag}</span>
                            <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${
                              isActive ? "bg-white/20 text-white" : "bg-slate-200/60 dark:bg-slate-800 text-slate-500 dark:text-slate-500"
                            }`}>
                              {count}
                            </span>
                          </button>
                        );
                      })}
                      {searchQuery && (
                        <button
                          onClick={() => {
                            playSound("click");
                            setSearchQuery("");
                          }}
                          className="text-xs font-semibold text-rose-500 hover:text-rose-600 dark:hover:text-rose-400 ml-1 underline underline-offset-4 cursor-pointer"
                        >
                          Clear filter
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Grid content & Sorting */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 border-b border-slate-150/60 dark:border-slate-900 pb-5">
                <div className="flex items-center gap-3">
                  <h3 className="font-display font-bold text-xl tracking-tight flex items-center gap-2">
                    <span>Publications</span>
                    {selectedCategory !== "all" && (
                      <span className="text-xs font-bold font-sans tracking-wide px-2.5 py-1 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 uppercase">
                        {selectedCategory}s
                      </span>
                    )}
                  </h3>
                  <span className="text-xs font-mono text-slate-400 dark:text-slate-500 bg-slate-150/50 dark:bg-slate-900 px-2 py-1 rounded-md">
                    {filteredPosts.length} matches
                  </span>
                </div>

                <div className="flex items-center gap-2.5 flex-wrap">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Sort by:</span>
                  <div className="inline-flex bg-slate-100 dark:bg-slate-900 p-1 rounded-xl border border-slate-200/40 dark:border-slate-800/80">
                    <button
                      id="sort-by-newest-btn"
                      onClick={() => {
                        playSound("click");
                        setSortBy("newest");
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold tracking-wide transition-all cursor-pointer flex items-center gap-1 ${
                        sortBy === "newest"
                          ? "bg-white dark:bg-slate-950 text-indigo-600 dark:text-indigo-400 shadow-sm font-extrabold"
                          : "text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
                      }`}
                    >
                      <Clock className="w-3.5 h-3.5" />
                      Newest
                    </button>
                    <button
                      id="sort-by-views-btn"
                      onClick={() => {
                        playSound("click");
                        setSortBy("views");
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold tracking-wide transition-all cursor-pointer flex items-center gap-1 ${
                        sortBy === "views"
                          ? "bg-white dark:bg-slate-950 text-indigo-600 dark:text-indigo-400 shadow-sm font-extrabold"
                          : "text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
                      }`}
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Popular
                    </button>
                    <button
                      id="sort-by-likes-btn"
                      onClick={() => {
                        playSound("click");
                        setSortBy("likes");
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold tracking-wide transition-all cursor-pointer flex items-center gap-1 ${
                        sortBy === "likes"
                          ? "bg-white dark:bg-slate-950 text-indigo-600 dark:text-indigo-400 shadow-sm font-extrabold"
                          : "text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
                      }`}
                    >
                      <Heart className="w-3.5 h-3.5" />
                      Most Liked
                    </button>
                  </div>

                  {/* Layout View Mode (Masonry / Grid) Toggle */}
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 sm:ml-2">Layout:</span>
                  <div className="inline-flex bg-slate-100 dark:bg-slate-900 p-1 rounded-xl border border-slate-200/40 dark:border-slate-800/80">
                    <button
                      id="layout-masonry-btn"
                      onClick={() => {
                        playSound("click");
                        setLayoutMode("masonry");
                      }}
                      className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                        layoutMode === "masonry"
                          ? "bg-white dark:bg-slate-950 text-indigo-600 dark:text-indigo-400 shadow-sm"
                          : "text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
                      }`}
                      title="Masonry Layout (Mixed Heights)"
                    >
                      <Columns3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      id="layout-grid-btn"
                      onClick={() => {
                        playSound("click");
                        setLayoutMode("grid");
                      }}
                      className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                        layoutMode === "grid"
                          ? "bg-white dark:bg-slate-950 text-indigo-600 dark:text-indigo-400 shadow-sm"
                          : "text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
                      }`}
                      title="Grid Layout (Aligned Rows)"
                    >
                      <Grid3X3 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              <AnimatePresence mode="popLayout">
                {sortedAndFilteredPosts.length === 0 ? (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0 }}
                    className="text-center py-24 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 max-w-md mx-auto shadow-sm"
                  >
                    <HelpCircle className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto mb-4" />
                    <h4 className="font-display font-bold text-lg">No Results Found</h4>
                    <p className="text-slate-400 dark:text-slate-500 text-sm mt-1 mb-6">
                      We couldn't find any publications matching your query. Try a different search.
                    </p>
                    <button
                      id="reset-search-btn"
                      onClick={() => {
                        setSearchQuery("");
                        setSelectedCategory("all");
                        setSortBy("newest");
                      }}
                      className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold tracking-wide uppercase transition-all shadow-md cursor-pointer"
                    >
                      Reset All Filters
                    </button>
                  </motion.div>
                ) : (
                  /* Standard bento/responsive grid or beautiful masonry layout depending on chosen layoutMode */
                  <motion.div
                    id="posts-layout-container"
                    layout
                    className={
                      layoutMode === "masonry"
                        ? "columns-1 sm:columns-2 lg:columns-3 xl:columns-4 gap-6 [column-fill:balance] w-full"
                        : "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 items-start"
                    }
                  >
                    {sortedAndFilteredPosts.map((post) => (
                      <div
                        key={post.id}
                        className={layoutMode === "masonry" ? "break-inside-avoid mb-6" : ""}
                      >
                        <PostCard
                          post={post}
                          onLike={handleLike}
                          onView={handleView}
                          onAddComment={handleAddComment}
                          onDeleteComment={handleDeleteComment}
                          onShare={handleShare}
                          isAdmin={isAdmin}
                          isLiked={likedPosts.includes(post.id)}
                          onHashtagClick={(tag) => setSearchQuery(`#${tag}`)}
                          adminSettings={adminSettings}
                          onProfileClick={() => {
                            playSound("click");
                            setShowAdminProfileModal(true);
                          }}
                          onCheckBlockedFeature={checkFeatureBlock}
                        />
                      </div>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Real-time Community Guestbook and Request Board (Desktop only) */}
              <div className="hidden md:block mt-12">
                <Guestbook 
                  isAdmin={isAdmin} 
                  currentUserProfile={currentUserProfile}
                  onRequireAuth={() => setIsAuthModalOpen(true)}
                  onCheckBlockedFeature={checkFeatureBlock}
                  adminName={adminSettings.adminName || "huryra"}
                />
              </div>

              {/* Premium Branding Hero Section */}
              <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-50 via-white to-sky-50 dark:from-slate-900/50 dark:via-slate-950 dark:to-slate-900/40 border border-slate-100 dark:border-slate-800/80 p-8 sm:p-12 mt-12 mb-6 text-center sm:text-left">
                {/* Background light glow */}
                <div className="absolute right-0 top-0 -mt-12 -mr-12 w-80 h-80 rounded-full bg-indigo-400/10 blur-3xl pointer-events-none" />
                <div className="absolute left-1/3 bottom-0 -mb-12 w-64 h-64 rounded-full bg-pink-400/5 blur-3xl pointer-events-none" />

                <div className="relative z-10 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
                  <div className="space-y-3.5 max-w-2xl">
                    <div className="inline-flex items-center gap-2 px-3 py-1 bg-indigo-500/10 dark:bg-indigo-400/10 text-indigo-600 dark:text-indigo-400 text-xs font-extrabold tracking-wider uppercase rounded-full border border-indigo-500/20">
                      Premium Media Curation
                    </div>
                    <h1 className="font-display font-extrabold text-3xl sm:text-5xl tracking-tight leading-none text-slate-900 dark:text-slate-100">
                      Curated Studio by <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-600 to-indigo-600 dark:from-blue-400 dark:to-purple-400">{adminSettings.adminName || "huryra"}</span>
                    </h1>
                    <p className="text-slate-500 dark:text-slate-400 text-sm sm:text-base leading-relaxed">
                      Discover high-fidelity cinematography and striking portrait photography curated with perfection. Play video logs, preview status updates, and download resources directly.
                    </p>
                  </div>

                  {/* Dynamic Analytics & Website Share Control */}
                  <div className="flex flex-col gap-3 text-xs font-mono text-slate-500 bg-white/50 dark:bg-slate-900/50 p-5 rounded-2xl border border-slate-150 dark:border-slate-800/80 shrink-0 max-w-[240px] w-full mx-auto sm:mx-0">
                    <div>
                      <span className="block font-bold text-slate-800 dark:text-slate-200">{posts.length} Publications</span>
                      <span className="block text-[10px]">Total managed posts</span>
                    </div>
                    <div>
                      <span className="block font-bold text-slate-800 dark:text-slate-200">
                        {posts.reduce((sum, p) => sum + p.views, 0).toLocaleString()} Views
                      </span>
                      <span className="block text-[10px]">Live traffic logged</span>
                    </div>
                    
                    <button
                      id="share-website-btn"
                      onClick={handleShareWebsite}
                      className="w-full mt-2 py-2 px-3 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold tracking-wide flex items-center justify-center gap-1.5 transition-all shadow-md hover:shadow-indigo-500/20 cursor-pointer text-center font-sans"
                    >
                      {websiteCopied ? <Check className="w-3.5 h-3.5 text-green-300 animate-bounce" /> : <Share2 className="w-3.5 h-3.5" />}
                      {websiteCopied ? "Link Copied!" : "Share Website"}
                    </button>
                  </div>
                </div>

                {/* Dynamic Secure Community Chat Hub (Desktop only) */}
                <div className="hidden md:block mt-16 border-t border-slate-200/60 dark:border-slate-800/80 pt-16">
                  <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center mb-10">
                    <span className="px-3 py-1 text-[10px] font-mono font-extrabold uppercase tracking-wider bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 border border-indigo-150 dark:border-indigo-900/30 rounded-full">
                      ⚡ Community secure chat hub
                    </span>
                    <h2 className="font-display font-black text-3xl sm:text-4xl tracking-tight mt-3 text-slate-900 dark:text-slate-100">
                      Live Secure Message Center
                    </h2>
                    <p className="text-sm text-slate-500 dark:text-slate-400 mt-2 max-w-xl mx-auto font-medium">
                      Connect and chat with other members or message {adminSettings.adminName || "Huryra"} directly. All fanpage chats are client-side encrypted for privacy and security.
                    </p>
                  </div>
                  <ChatSystem
                    currentUserProfile={currentUserProfile}
                    onOpenAuth={() => {
                      playSound("click");
                      setIsAuthModalOpen(true);
                    }}
                    onCheckBlockedFeature={checkFeatureBlock}
                    adminName={adminSettings.adminName || "huryra"}
                  />
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Security Passcode Modal */}
      <PasscodeModal
        isOpen={isPasscodeModalOpen}
        onClose={() => setIsPasscodeModalOpen(false)}
        onSubmit={handleAdminPasscodeSubmit}
      />

      {/* User Auth & Profile Modal */}
      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        currentUserProfile={currentUserProfile}
        setCurrentUserProfile={setCurrentUserProfile}
      />

      {/* Admin Profile Details Modal */}
      <AnimatePresence>
        {showAdminProfileModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            {/* Blurry Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => {
                playSound("click");
                setShowAdminProfileModal(false);
              }}
              className="absolute inset-0 bg-slate-950/60 backdrop-blur-md"
            />

            {/* Profile Card */}
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              transition={{ type: "spring", damping: 25, stiffness: 350 }}
              className="relative w-full max-w-md overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 text-center shadow-2xl z-10 animate-fade-in"
            >
              {/* Card top banner glow */}
              <div className="absolute top-0 inset-x-0 h-2 bg-gradient-to-r from-blue-500 via-indigo-500 to-purple-500" />
              
              {/* Close Button */}
              <button
                onClick={() => {
                  playSound("click");
                  setShowAdminProfileModal(false);
                }}
                className="absolute top-4 right-4 p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-all cursor-pointer"
                title="Close"
              >
                <span className="text-xl font-bold block leading-none w-5 h-5">×</span>
              </button>

              {/* Huge Profile Avatar Box */}
              <div 
                onClick={() => {
                  playSound("click");
                  setZoomProfilePhoto(true);
                }}
                className="relative mt-4 mb-4 mx-auto w-28 h-28 sm:w-32 sm:h-32 rounded-full p-1 border-2 border-indigo-500/30 dark:border-indigo-500/50 bg-slate-50 dark:bg-slate-950 shadow-xl overflow-hidden group cursor-zoom-in"
                title="Click to zoom profile photo"
              >
                <img
                  src={adminSettings.adminPhotoUrl}
                  alt={adminSettings.adminName}
                  className="w-full h-full object-cover rounded-full group-hover:scale-110 transition-transform duration-300"
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    // fallbacks
                    (e.target as HTMLImageElement).src = "/src/assets/images/admin_profile_1782843481496.jpg";
                  }}
                />
                {/* Hover overlay icon */}
                <div className="absolute inset-0 bg-slate-950/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center rounded-full">
                  <span className="text-[10px] font-bold text-white uppercase tracking-wider bg-black/40 px-2.5 py-1 rounded-md">Zoom</span>
                </div>
              </div>

              {/* Admin Name & Verification Style */}
              <div className="flex items-center justify-center gap-2 mb-2">
                <h3 className="font-display font-black text-xl tracking-tight text-slate-900 dark:text-slate-100">
                  {adminSettings.adminName}
                </h3>
                <VerifiedTick styleName={adminSettings.tickStyle} />
              </div>

              {/* Role Indicator */}
              <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-100 dark:border-indigo-900/30 text-indigo-600 dark:text-indigo-400 text-[10px] font-mono tracking-wider uppercase font-extrabold rounded-full mb-4">
                <Sparkles className="w-3 h-3 text-indigo-500 animate-spin" />
                Verified Curator
              </div>

              {/* Bio Description */}
              <p className="text-slate-500 dark:text-slate-400 text-xs sm:text-sm leading-relaxed mb-6 px-2">
                Curator and Director of Social xx. Publishing cinematic videography, high-quality portrait visuals, sound waves, and verified updates. Click on any publication to check interactive comments and views.
              </p>

              {/* Stat Counters Dashboard */}
              <div className="grid grid-cols-3 gap-3 bg-slate-50 dark:bg-slate-950 p-4 rounded-2xl border border-slate-100 dark:border-slate-800">
                <div className="text-center">
                  <span className="block font-black text-sm text-slate-950 dark:text-white">
                    {posts.length}
                  </span>
                  <span className="block text-[9px] font-mono uppercase text-slate-400 font-bold tracking-wider mt-0.5">
                    Posts
                  </span>
                </div>
                <div className="text-center border-x border-slate-200 dark:border-slate-800">
                  <span className="block font-black text-sm text-slate-950 dark:text-white">
                    {posts.reduce((sum, p) => sum + p.views, 0).toLocaleString()}
                  </span>
                  <span className="block text-[9px] font-mono uppercase text-slate-400 font-bold tracking-wider mt-0.5">
                    Views
                  </span>
                </div>
                <div className="text-center">
                  <span className="block font-black text-sm text-slate-950 dark:text-white">
                    {posts.reduce((sum, p) => sum + p.likes, 0).toLocaleString()}
                  </span>
                  <span className="block text-[9px] font-mono uppercase text-slate-400 font-bold tracking-wider mt-0.5">
                    Likes
                  </span>
                </div>
              </div>

              {/* Quick Action Button */}
              <button
                onClick={() => {
                  playSound("click");
                  setShowAdminProfileModal(false);
                }}
                className="w-full mt-5 py-2.5 bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 rounded-xl font-bold tracking-wider text-xs uppercase transition-all shadow-md cursor-pointer"
              >
                Close Profile
              </button>

            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Zoom Profile Photo Lightbox */}
      <AnimatePresence>
        {zoomProfilePhoto && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => {
                playSound("click");
                setZoomProfilePhoto(false);
              }}
              className="absolute inset-0 bg-black/85 backdrop-blur-xl cursor-zoom-out"
            />
            
            <motion.div
              initial={{ opacity: 0, scale: 0.85 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.85 }}
              transition={{ type: "spring", damping: 25, stiffness: 350 }}
              className="relative max-w-lg max-h-[85vh] overflow-hidden rounded-3xl border border-white/10 shadow-2xl z-20 flex flex-col items-center bg-slate-950"
            >
              {/* Image */}
              <img
                src={adminSettings.adminPhotoUrl}
                alt={adminSettings.adminName}
                className="max-w-full max-h-[70vh] object-contain rounded-t-2xl select-none"
                referrerPolicy="no-referrer"
                onError={(e) => {
                  (e.target as HTMLImageElement).src = "/src/assets/images/admin_profile_1782843481496.jpg";
                }}
              />
              
              {/* Footer */}
              <div className="w-full p-4 bg-slate-900 dark:bg-slate-950 border-t border-white/5 flex items-center justify-between text-white shrink-0">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm">{adminSettings.adminName}</span>
                  <VerifiedTick styleName={adminSettings.tickStyle} />
                </div>
                <button
                  onClick={() => {
                    playSound("click");
                    setZoomProfilePhoto(false);
                  }}
                  className="px-4 py-1.5 bg-white/10 hover:bg-white/20 rounded-xl text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer"
                >
                  Close
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Luxury Brand Splash Screen Loader */}
      <AnimatePresence>
        {isLoading && (
          <motion.div
            initial={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.5, ease: "easeInOut" }}
            className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950 text-slate-100"
          >
            {/* Ambient Background Glows */}
            <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-80 h-80 rounded-full bg-indigo-500/10 blur-3xl pointer-events-none" />
            <div className="absolute bottom-1/4 left-1/2 -translate-x-1/2 w-80 h-80 rounded-full bg-purple-500/10 blur-3xl pointer-events-none" />

            <div className="relative text-center space-y-6 max-w-sm px-6">
              {/* Premium Logo Ring */}
              <div className="relative w-24 h-24 mx-auto flex items-center justify-center bg-slate-900 border border-slate-800/80 rounded-full shadow-2xl">
                <div className="absolute inset-0 rounded-full border border-indigo-500/30 animate-ping duration-1500 pointer-events-none" />
                <span className="text-5xl animate-pulse select-none">⚧️</span>
              </div>

              {/* Title & Subtitle */}
              <div className="space-y-1">
                <h2 className="font-display font-extrabold text-2xl tracking-widest bg-gradient-to-r from-blue-400 via-indigo-400 to-purple-400 bg-clip-text text-transparent">
                  SOCIAL XX
                </h2>
                <p className="text-[10px] font-mono tracking-[0.25em] text-indigo-400 uppercase font-bold">
                  Curated Media Studio
                </p>
              </div>

              {/* Loader Line */}
              <div className="w-48 h-1 bg-slate-900 rounded-full overflow-hidden mx-auto border border-slate-800 relative">
                <motion.div
                  animate={{ x: ["-100%", "100%"] }}
                  transition={{ repeat: Infinity, duration: 1.5, ease: "linear" }}
                  className="absolute top-0 left-0 w-1/2 h-full bg-gradient-to-r from-blue-500 via-indigo-500 to-purple-500 rounded-full"
                />
              </div>

              <p className="text-xs text-slate-500 font-medium">
                Loading high-fidelity cinematics...
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Bottom Sticky Navigation Bar for Mobile Edge */}
      <div className="fixed bottom-4 left-4 right-4 z-40 bg-slate-900/90 dark:bg-slate-950/95 backdrop-blur-md border border-slate-800/80 dark:border-slate-800/60 rounded-2xl p-2.5 shadow-2xl flex items-center justify-around max-w-sm mx-auto md:hidden animate-fade-in">
        <button
          onClick={() => {
            playSound("click");
            setCommunityDrawerActiveTab("guestbook");
            setIsCommunityDrawerOpen(true);
          }}
          className={`flex flex-col items-center gap-1 transition-all bg-transparent border-none cursor-pointer ${
            isCommunityDrawerOpen && communityDrawerActiveTab === "guestbook"
              ? "text-indigo-500 font-extrabold"
              : "text-slate-400 hover:text-white"
          }`}
        >
          <Sparkles className="w-5 h-5 text-indigo-400" />
          <span className="text-[10px] font-bold tracking-wider font-mono">Sign Board</span>
        </button>
        
        <button
          onClick={() => {
            playSound("click");
            setCommunityDrawerActiveTab("chat");
            setIsCommunityDrawerOpen(true);
          }}
          className={`flex flex-col items-center gap-1 transition-all bg-transparent border-none cursor-pointer ${
            isCommunityDrawerOpen && communityDrawerActiveTab === "chat"
              ? "text-indigo-500 font-extrabold"
              : "text-slate-400 hover:text-white"
          }`}
        >
          <MessageSquare className="w-5 h-5 text-sky-400" />
          <span className="text-[10px] font-bold tracking-wider font-mono">Message Box</span>
        </button>

        <button
          onClick={() => {
            playSound("click");
            setCommunityDrawerActiveTab("online");
            setIsCommunityDrawerOpen(true);
          }}
          className={`flex flex-col items-center gap-1 transition-all bg-transparent border-none cursor-pointer ${
            isCommunityDrawerOpen && communityDrawerActiveTab === "online"
              ? "text-indigo-500 font-extrabold"
              : "text-slate-400 hover:text-white"
          }`}
        >
          <div className="relative">
            <Users className="w-5 h-5 text-emerald-400" />
            <span className="absolute -top-0.5 -right-0.5 w-2 h-2 bg-emerald-500 rounded-full border border-slate-950 animate-pulse" />
          </div>
          <span className="text-[10px] font-bold tracking-wider font-mono">Online Fans</span>
        </button>
      </div>

      {/* Community Drawer Bottom Sheet */}
      <CommunityDrawer
        isOpen={isCommunityDrawerOpen}
        onClose={() => setIsCommunityDrawerOpen(false)}
        activeTab={communityDrawerActiveTab}
        setActiveTab={setCommunityDrawerActiveTab}
        currentUserProfile={currentUserProfile}
        onRequireAuth={() => {
          setIsCommunityDrawerOpen(false);
          setIsAuthModalOpen(true);
        }}
        isAdmin={isAdmin}
        onCheckBlockedFeature={checkFeatureBlock}
        adminName={adminSettings.adminName || "huryra"}
        adminSettings={adminSettings}
      />

      {/* Real-time Blocked User Overlay Popup */}
      <AnimatePresence>
        {currentUserProfile?.isBanned && (
          <BlockedUserOverlay
            profile={currentUserProfile}
            onLogout={() => {
              signOut(auth).catch(console.error);
              setCurrentUserProfile(null);
            }}
          />
        )}
      </AnimatePresence>

      {/* Real-time Network Connection Check */}
      <AnimatePresence>
        {!isOnline && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[10000] flex flex-col items-center justify-center bg-slate-950/90 backdrop-blur-md text-white p-6 text-center select-none"
          >
            <motion.div
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 20 }}
              className="max-w-md bg-slate-900 border border-slate-800 p-8 rounded-3xl shadow-2xl flex flex-col items-center space-y-6"
            >
              <div className="w-16 h-16 rounded-full bg-rose-500/10 flex items-center justify-center text-rose-500 animate-pulse">
                <WifiOff className="w-8 h-8" />
              </div>
              <div className="space-y-2">
                <h3 className="text-xl font-bold tracking-tight text-white">No Internet Connection</h3>
                <h4 className="text-lg font-bold text-rose-400">انٹرنیٹ کنکشن غائب ہے</h4>
                <p className="text-sm text-slate-400">
                  Please check your internet connection. Reels and posts cannot be scrolled or updated until you are online.
                </p>
                <p className="text-xs text-slate-500 font-mono">
                  برائے مہربانی اپنا انٹرنیٹ آن کریں تا کہ ایپ کام کر سکے۔
                </p>
              </div>
              <div className="flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-950/80 border border-slate-800 text-xs text-slate-400 font-mono">
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-indigo-500" />
                <span>Waiting for internet connection...</span>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showConnectedToast && (
          <motion.div
            initial={{ opacity: 0, y: -50 }}
            animate={{ opacity: 1, y: 16 }}
            exit={{ opacity: 0, y: -50 }}
            className="fixed top-4 left-1/2 -translate-x-1/2 z-[10001] bg-emerald-600 border border-emerald-500 text-white px-5 py-3 rounded-2xl shadow-xl flex items-center gap-3 font-sans"
          >
            <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center text-white">
              <Wifi className="w-4 h-4" />
            </div>
            <div className="text-left">
              <div className="text-xs font-bold">Internet Connected</div>
              <div className="text-[10px] opacity-90 font-bold">انٹرنیٹ بحال ہو گیا</div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Real-time Blocked Feature Alert Dialog / Modal */}
      <AnimatePresence>
        {blockedFeatureInfo && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[10005] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm"
          >
            <motion.div
              initial={{ scale: 0.95, y: 15 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 15 }}
              className="relative w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-2xl overflow-hidden flex flex-col items-center text-center space-y-5"
            >
              {/* Top ambient color ring */}
              <div className="absolute top-0 inset-x-0 h-1.5 bg-gradient-to-r from-red-500 via-rose-500 to-amber-500" />
              
              {/* Lock icon */}
              <div className="w-14 h-14 rounded-full bg-rose-500/10 dark:bg-rose-500/5 text-rose-500 dark:text-rose-400 border border-rose-500/20 flex items-center justify-center animate-bounce mt-2">
                <Lock className="w-7 h-7" />
              </div>

              <div className="space-y-2">
                <h3 className="font-display font-extrabold text-xl tracking-tight text-slate-900 dark:text-slate-100 uppercase">
                  Feature Blocked By Admin
                </h3>
                <p className="text-xs text-rose-600 dark:text-rose-400 font-bold uppercase tracking-widest bg-rose-500/10 dark:bg-rose-500/5 px-3 py-1 rounded-full inline-block">
                  {blockedFeatureInfo.label}
                </p>
                <p className="text-sm font-medium text-slate-500 dark:text-slate-400 max-w-sm pt-2">
                  This feature is off by admin. Message admin to request for it on.
                </p>
                <p className="text-xs text-slate-400 dark:text-slate-500 font-bold tracking-wide italic leading-none mt-1.5">
                  یہ فیچر ایڈمن کی طرف سے بند کیا گیا ہے۔ کھولنے کی درخواست کے لیے ایڈمن سے رابطہ کریں۔
                </p>
              </div>

              {/* Dynamic countdown timer showing when it unlocks */}
              <div className="w-full bg-slate-50 dark:bg-slate-950 p-4 rounded-2xl border border-slate-100 dark:border-slate-800/80 flex flex-col items-center justify-center space-y-1">
                <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">
                  Unlocks Automatically In
                </span>
                <span className="font-mono text-lg font-black tracking-tight text-red-600 dark:text-red-500 animate-pulse">
                  {getRemainingTimeStr(blockedFeatureInfo.unlockTime)}
                </span>
                <span className="text-[9px] font-mono text-slate-400 dark:text-slate-500">
                  {new Date(blockedFeatureInfo.unlockTime).toLocaleString()}
                </span>
              </div>

              {/* Action Button */}
              <button
                type="button"
                onClick={() => { playSound("click"); setBlockedFeatureInfo(null); }}
                className="w-full py-3 px-4 bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-slate-200 text-white dark:text-slate-950 font-bold rounded-2xl cursor-pointer transition-colors shadow-md border-none"
              >
                Understood / ٹھیک ہے
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* =================== REAL-TIME BLOCKED USER OVERLAY PANEL =================== */
interface BlockedUserOverlayProps {
  profile: UserProfile;
  onLogout: () => void;
}

function BlockedUserOverlay({ profile, onLogout }: BlockedUserOverlayProps) {
  const [timeLeft, setTimeLeft] = useState<number>(0);
  const [appealEmail, setAppealEmail] = useState(profile.email || "");
  const [appealMsg, setAppealMsg] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const bannedAt = profile.bannedAt || 0;
  const tenMinutes = 10 * 60 * 1000;

  useEffect(() => {
    const updateTimer = async () => {
      const elapsed = Date.now() - bannedAt;
      const remaining = Math.max(0, tenMinutes - elapsed);
      setTimeLeft(remaining);

      // If timer hits zero, auto-unblock the user
      if (remaining === 0 && profile.isBanned) {
        try {
          const userRef = doc(db, "users", profile.uid);
          await updateDoc(userRef, {
            isBanned: false,
            bannedAt: null
          });
        } catch (err) {
          console.error("Error auto-unblocking user:", err);
        }
      }
    };

    updateTimer();
    const timerId = setInterval(updateTimer, 1000);
    return () => clearInterval(timerId);
  }, [bannedAt, profile.isBanned, profile.uid]);

  const handleSubmitAppeal = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setErrorMsg("");
    setSuccessMsg("");
    playSound("click");

    if (!appealEmail.trim() || !appealMsg.trim()) {
      setErrorMsg("Please fill in all fields.");
      setIsSubmitting(false);
      playSound("error");
      return;
    }

    try {
      const requestRef = doc(collection(db, "unban_requests"));
      await setDoc(requestRef, {
        id: requestRef.id,
        email: appealEmail.trim().toLowerCase(),
        message: appealMsg.trim(),
        uid: profile.uid,
        username: profile.username || "",
        createdAt: Date.now()
      });

      setSuccessMsg("Apki request admin ko bhej di gayi hai. Admin review karega.");
      setAppealMsg("");
      playSound("success");
    } catch (err) {
      console.error("Error submitting unban request:", err);
      setErrorMsg("Failed to submit request. Please try again.");
      playSound("error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const minutes = Math.floor(timeLeft / 60000);
  const seconds = Math.floor((timeLeft % 60000) / 1000);

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/90 backdrop-blur-md overflow-y-auto">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-2xl relative overflow-hidden"
      >
        {/* Glow Top Bar */}
        <div className="absolute top-0 inset-x-0 h-1.5 bg-gradient-to-r from-rose-500 via-pink-500 to-rose-600 animate-pulse" />

        <div className="text-center space-y-3">
          <div className="w-16 h-16 rounded-full bg-rose-500/10 text-rose-500 flex items-center justify-center mx-auto shadow-md">
            <ShieldAlert className="w-8 h-8 animate-bounce" />
          </div>
          
          <h2 className="font-display font-black text-2xl tracking-tight text-slate-900 dark:text-slate-100 uppercase">
            YOU ARE BLOCKED BY ADMIN!
          </h2>

          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed font-semibold">
            Apka account admin ne temporary block kar diya hai.
          </p>

          {/* Countdown Clock UI */}
          <div className="inline-flex flex-col items-center justify-center bg-slate-50 dark:bg-slate-950 border border-slate-200/50 dark:border-slate-800/80 px-6 py-3.5 rounded-2xl shadow-inner">
            <span className="text-[10px] font-mono uppercase tracking-widest text-slate-400 font-extrabold flex items-center gap-1">
              <Clock className="w-3 h-3 text-rose-500" />
              Automatic Unblock countdown
            </span>
            <span className="text-3xl font-mono font-black text-rose-500 tracking-tight mt-1">
              {minutes}m {seconds}s
            </span>
          </div>
        </div>

        {/* Appeal Form Section */}
        <div className="mt-8 border-t border-slate-100 dark:border-slate-800/80 pt-6 space-y-4">
          <h3 className="text-xs font-black uppercase tracking-wider text-slate-400 dark:text-slate-500">
            Send Request to Admin / Appeal Block
          </h3>

          {errorMsg && (
            <div className="p-3 bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 text-xs font-semibold rounded-xl flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg ? (
            <div className="p-4 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 text-xs font-semibold rounded-2xl flex flex-col items-center gap-2 text-center">
              <Check className="w-6 h-6 text-emerald-500" />
              <span>{successMsg}</span>
            </div>
          ) : (
            <form onSubmit={handleSubmitAppeal} className="space-y-4">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-1">
                  Registered Email Address
                </label>
                <input
                  type="email"
                  required
                  placeholder="e.g. your-email@gmail.com"
                  value={appealEmail}
                  onChange={(e) => setAppealEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 border rounded-xl text-sm bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-1">
                  Your Appeal Message / Apna Masla
                </label>
                <textarea
                  required
                  rows={3}
                  placeholder="Likhiye kyun aapka account unblock kiya jaye..."
                  value={appealMsg}
                  onChange={(e) => setAppealMsg(e.target.value)}
                  className="w-full px-3.5 py-2.5 border rounded-xl text-xs bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none resize-none leading-relaxed"
                />
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold uppercase tracking-wider transition-all cursor-pointer disabled:opacity-50 border-none flex items-center justify-center gap-1.5"
              >
                {isSubmitting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                <span>Send Request</span>
              </button>
            </form>
          )}
        </div>

        {/* Footer actions: Logout */}
        <div className="mt-6 flex justify-center border-t border-slate-100 dark:border-slate-800/40 pt-4">
          <button
            onClick={() => {
              playSound("click");
              onLogout();
            }}
            className="text-xs font-bold text-slate-500 hover:text-rose-500 hover:underline tracking-wide uppercase transition-colors bg-transparent border-none cursor-pointer"
          >
            Logout / Use Another Account
          </button>
        </div>
      </motion.div>
    </div>
  );
}
