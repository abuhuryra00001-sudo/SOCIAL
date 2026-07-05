import React from "react";
import { Sun, Moon, Settings, LogOut, Video, Image, Grid, Search, FileText, Mic, Heart, User, Home, Flame, Sparkles, Film, Award, Shield, Globe, Crown, Star, Play, Music, Camera, MessageSquare, Users, Zap, Smartphone, Bell, MoreVertical, MoreHorizontal } from "lucide-react";
import { UserProfile, AdminSettings } from "../types";
import { playSound } from "../utils/sound";

export function AppLogo({ logo, logoUrl, className = "w-9 h-9 select-none shrink-0" }: { logo?: string; logoUrl?: string; className?: string }) {
  if (logoUrl && logoUrl.trim() !== "") {
    let resolvedUrl = logoUrl;
    const driveIdMatch = logoUrl.match(/(?:id=|\/d\/|detail\/|file\/d\/)([\w-]{25,})/);
    if (driveIdMatch) {
      resolvedUrl = `https://lh3.googleusercontent.com/d/${driveIdMatch[1]}`;
    }
    return (
      <img
        src={resolvedUrl}
        alt="App Logo"
        className={`${className} object-cover rounded-xl border border-slate-200 dark:border-slate-800`}
        referrerPolicy="no-referrer"
        onError={(e) => {
          (e.target as HTMLImageElement).style.display = 'none';
        }}
      />
    );
  }

  const iconClass = `${className} transition-all duration-300 hover:scale-110`;

  switch (logo) {
    case "Sparkles": return <Sparkles className={`${iconClass} text-indigo-500`} />;
    case "Flame": return <Flame className={`${iconClass} text-rose-500`} />;
    case "Film": return <Film className={`${iconClass} text-blue-500`} />;
    case "Video": return <Video className={`${iconClass} text-indigo-500`} />;
    case "Image": return <Image className={`${iconClass} text-teal-500`} />;
    case "Mic": return <Mic className={`${iconClass} text-pink-500`} />;
    case "Heart": return <Heart className={`${iconClass} text-red-500 fill-red-500`} />;
    case "Award": return <Award className={`${iconClass} text-yellow-500`} />;
    case "Shield": return <Shield className={`${iconClass} text-indigo-500`} />;
    case "Globe": return <Globe className={`${iconClass} text-cyan-500`} />;
    case "Crown": return <Crown className={`${iconClass} text-amber-500`} />;
    case "Star": return <Star className={`${iconClass} text-yellow-400 fill-yellow-400`} />;
    case "Play": return <Play className={`${iconClass} text-emerald-500 fill-emerald-500`} />;
    case "Music": return <Music className={`${iconClass} text-purple-500`} />;
    case "Camera": return <Camera className={`${iconClass} text-slate-500`} />;
    case "MessageSquare": return <MessageSquare className={`${iconClass} text-sky-500`} />;
    case "Users": return <Users className={`${iconClass} text-violet-500`} />;
    case "Zap": return <Zap className={`${iconClass} text-yellow-500 fill-yellow-500`} />;
    case "Smartphone": return <Smartphone className={`${iconClass} text-neutral-500`} />;
    case "Trans":
    default:
      return (
        <span className="text-3xl sm:text-4xl select-none" role="img" aria-label="logo">
          ⚧️
        </span>
      );
  }
}

interface NavbarProps {
  darkMode: boolean;
  toggleDarkMode: () => void;
  onAdminClick: () => void;
  isAdmin: boolean;
  onLogout: () => void;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  selectedCategory: "all" | "video" | "image" | "text" | "voice" | "liked";
  setSelectedCategory: (category: "all" | "video" | "image" | "text" | "voice" | "liked") => void;
  onSearchFocus?: () => void;
  currentUserProfile: UserProfile | null;
  onAuthClick: () => void;
  currentView: "feed" | "settings" | "eighteen_plus";
  setCurrentView: (view: "feed" | "settings" | "eighteen_plus") => void;
  isEighteenPlusUnlocked: boolean;
  adminSettings: AdminSettings;
  unreadCategoryCounts?: Record<string, number>;
  notifications?: {
    id: string;
    type: "post" | "message" | "guestbook" | "settings";
    title: string;
    message: string;
    time: number;
  }[];
  unreadNotificationsCount?: number;
  onMarkAllNotificationsRead?: () => void;
  onNotificationClick?: (id: string) => void;
}

export default function Navbar({
  darkMode,
  toggleDarkMode,
  onAdminClick,
  isAdmin,
  onLogout,
  searchQuery,
  setSearchQuery,
  selectedCategory,
  setSelectedCategory,
  onSearchFocus,
  currentUserProfile,
  onAuthClick,
  currentView,
  setCurrentView,
  isEighteenPlusUnlocked,
  adminSettings,
  unreadCategoryCounts = {},
  notifications = [],
  unreadNotificationsCount = 0,
  onMarkAllNotificationsRead,
  onNotificationClick,
}: NavbarProps) {
  const [isVisible, setIsVisible] = React.useState(true);
  const lastScrollY = React.useRef(0);
  const [showThreeDotMenu, setShowThreeDotMenu] = React.useState(false);
  const [showBellMenu, setShowBellMenu] = React.useState(false);

  React.useEffect(() => {
    const handleScroll = () => {
      const currentScrollY = window.scrollY;
      
      // If we are at the very top, make sure navbar is visible
      if (currentScrollY <= 15) {
        setIsVisible(true);
        return;
      }

      const diff = currentScrollY - lastScrollY.current;
      
      // Filter out micro scrolls to prevent jitter
      if (Math.abs(diff) > 5) {
        if (diff > 0) {
          // Scrolling down (page content goes up) -> hide navbar
          setIsVisible(false);
        } else {
          // Scrolling up (page content goes down) -> show navbar
          setIsVisible(true);
        }
        lastScrollY.current = currentScrollY;
      }
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", handleScroll);
    };
  }, []);

  const fontMap: { [key: string]: string } = {
    sans: "font-sans",
    display: "font-display",
    mono: "font-mono",
    outfit: "font-outfit",
    serifLux: "font-serif-lux",
    bebas: "font-bebas tracking-wide",
    cinzel: "font-cinzel tracking-wide",
  };

  const styleMap: { [key: string]: string } = {
    cyber: "bg-gradient-to-r from-blue-600 via-indigo-500 to-purple-600 dark:from-blue-400 dark:via-purple-400 dark:to-pink-400 bg-clip-text text-transparent font-extrabold",
    sunset: "bg-gradient-to-r from-amber-500 via-rose-500 to-pink-600 dark:from-amber-400 dark:via-rose-400 dark:to-pink-400 bg-clip-text text-transparent font-extrabold",
    gold: "bg-gradient-to-r from-yellow-600 via-amber-500 to-yellow-500 dark:from-yellow-400 dark:via-amber-400 dark:to-yellow-300 bg-clip-text text-transparent font-black",
    emerald: "bg-gradient-to-r from-teal-600 via-emerald-500 to-green-500 dark:from-teal-400 dark:via-emerald-400 dark:to-green-400 bg-clip-text text-transparent font-bold",
    ice: "bg-gradient-to-r from-cyan-600 via-sky-500 to-indigo-600 dark:from-cyan-400 dark:via-sky-400 dark:to-indigo-400 bg-clip-text text-transparent font-extrabold",
    solid: "text-slate-900 dark:text-white font-extrabold",
  };

  const chosenFontClass = fontMap[adminSettings.appFont || "display"] || "font-display";
  const chosenStyleClass = styleMap[adminSettings.appStyle || "cyber"] || styleMap.cyber;
  const appNameDisplay = adminSettings.appName || "Social xx";

  return (
    <header className={`sticky top-0 z-40 w-full border-b backdrop-blur-md bg-opacity-80 transition-all duration-300 border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-950/90 text-slate-900 dark:text-slate-100 shadow-sm transform ${
      isVisible ? "translate-y-0" : "-translate-y-full"
    }`}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between py-4 gap-4">
          
          {/* Logo & Branding */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <AppLogo logo={adminSettings.appLogo} logoUrl={adminSettings.appLogoUrl} className="w-9 h-9" />
              <div className="flex flex-col">
                <span className={`${chosenFontClass} ${chosenStyleClass} text-xl sm:text-2xl tracking-wider uppercase`}>
                  {appNameDisplay}
                </span>
                <span className="text-[10px] font-mono font-bold tracking-wider text-slate-400 dark:text-slate-500 mt-0.5">
                  by {adminSettings.adminName || "huryra"}
                </span>
              </div>
            </div>

            {/* Mobile Controls Row */}
            <div className="flex items-center gap-1.5 md:hidden">
              <button
                onClick={() => {
                  playSound("click");
                  setCurrentView("feed");
                }}
                className={`p-2 rounded-xl transition-all border ${
                  currentView === "feed" 
                    ? "bg-indigo-600 border-indigo-600 text-white shadow-xs" 
                    : "border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300"
                }`}
                title="Home Feed"
              >
                <Home className="w-4.5 h-4.5" />
              </button>

              {isEighteenPlusUnlocked && (
                <button
                  onClick={() => {
                    playSound("click");
                    setCurrentView("eighteen_plus");
                  }}
                  className={`px-2 py-1.5 rounded-xl text-[10px] font-black tracking-tighter transition-all border animate-pulse ${
                    currentView === "eighteen_plus"
                      ? "bg-rose-600 border-rose-600 text-white shadow-md shadow-rose-600/50"
                      : "border-rose-500/30 bg-rose-950/10 text-rose-500 hover:bg-rose-950/30"
                  }`}
                  title="18+ Section"
                >
                  18+
                </button>
              )}

              {/* Notification Bell Dropdown */}
              <div className="relative">
                <button
                  onClick={() => {
                    playSound("click");
                    setShowBellMenu(!showBellMenu);
                    setShowThreeDotMenu(false);
                  }}
                  className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center cursor-pointer transition-all relative"
                  title="Notifications"
                >
                  <Bell className="w-4.5 h-4.5" />
                  {unreadNotificationsCount > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 bg-red-500 rounded-full animate-ping" />
                  )}
                </button>
                
                {showBellMenu && (
                  <>
                    <div className="fixed inset-0 z-45" onClick={() => setShowBellMenu(false)} />
                    <div className="absolute right-0 mt-2 w-72 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 shadow-xl z-50 overflow-hidden text-slate-700 dark:text-slate-300 animate-fade-in max-h-80 flex flex-col">
                      <div className="p-2.5 bg-slate-50 dark:bg-slate-900 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                        <span className="text-[10px] font-extrabold tracking-wide uppercase">Activity Log</span>
                        {unreadNotificationsCount > 0 && (
                          <button
                            onClick={() => {
                              onMarkAllNotificationsRead?.();
                            }}
                            className="text-[9px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer bg-transparent border-none"
                          >
                            Mark all as read
                          </button>
                        )}
                      </div>
                      <div className="overflow-y-auto flex-1 divide-y divide-slate-100 dark:divide-slate-800/40">
                        {notifications.length > 0 ? (
                          notifications.map((n) => {
                            return (
                              <div
                                key={n.id}
                                onClick={() => {
                                  onNotificationClick?.(n.id);
                                  setShowBellMenu(false);
                                }}
                                className="p-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-900/60 cursor-pointer transition-all flex items-start gap-2 text-xs"
                              >
                                <span className="text-sm shrink-0 mt-0.5">
                                  {n.type === "post" ? "🎬" : n.type === "guestbook" ? "📝" : n.type === "message" ? "💬" : "⚙️"}
                                </span>
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center justify-between gap-1">
                                    <span className="text-[9px] font-bold text-indigo-600 dark:text-indigo-400 truncate">{n.title}</span>
                                    <span className="text-[7px] text-slate-400 font-mono">
                                      {new Date(n.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                    </span>
                                  </div>
                                  <p className="text-[10px] text-slate-600 dark:text-slate-300 mt-0.5 line-clamp-2 leading-tight">
                                    {n.message}
                                  </p>
                                </div>
                              </div>
                            );
                          })
                        ) : (
                          <div className="p-6 text-center text-slate-400 dark:text-slate-500 flex flex-col items-center justify-center gap-1.5">
                            <Bell className="w-6 h-6 opacity-30 animate-pulse" />
                            <span className="text-[10px] font-semibold">No notifications</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </>
                )}
              </div>

              {/* 3-Dot Dropdown */}
              <div className="relative">
                <button
                  onClick={() => {
                    playSound("click");
                    setShowThreeDotMenu(!showThreeDotMenu);
                    setShowBellMenu(false);
                  }}
                  className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center cursor-pointer transition-all"
                  title="More"
                >
                  <MoreHorizontal className="w-4.5 h-4.5" />
                </button>
                
                {showThreeDotMenu && (
                  <>
                    <div className="fixed inset-0 z-45" onClick={() => setShowThreeDotMenu(false)} />
                    <div className="absolute right-0 mt-2 w-48 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 shadow-xl z-50 p-1.5 flex flex-col gap-0.5 text-slate-700 dark:text-slate-300 animate-fade-in">
                      <button
                        onClick={() => {
                          playSound("click");
                          setShowThreeDotMenu(false);
                          onAuthClick();
                        }}
                        className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-900 flex items-center gap-2.5 text-[11px] font-semibold transition-all"
                      >
                        {currentUserProfile ? (
                          <>
                            <img
                              src={currentUserProfile.photoUrl || "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=100&q=80"}
                              alt={currentUserProfile.name}
                              className="w-5 h-5 rounded-full object-cover shrink-0"
                            />
                            <span className="truncate">@{currentUserProfile.username}</span>
                          </>
                        ) : (
                          <>
                            <User className="w-4 h-4 text-indigo-500" />
                            <span>Join Fanpage</span>
                          </>
                        )}
                      </button>

                      <button
                        onClick={() => {
                          playSound("click");
                          toggleDarkMode();
                        }}
                        className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-900 flex items-center gap-2.5 text-[11px] font-semibold transition-all"
                      >
                        {darkMode ? (
                          <>
                            <Sun className="w-4 h-4 text-amber-500" />
                            <span>Light Mode</span>
                          </>
                        ) : (
                          <>
                            <Moon className="w-4 h-4 text-slate-500" />
                            <span>Dark Mode</span>
                          </>
                        )}
                      </button>

                      <button
                        onClick={() => {
                          playSound("click");
                          setShowThreeDotMenu(false);
                          setCurrentView("settings");
                        }}
                        className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-900 flex items-center gap-2.5 text-[11px] font-semibold transition-all"
                      >
                        <Settings className="w-4 h-4 text-indigo-500" />
                        <span>App Settings</span>
                      </button>

                      {isAdmin && (
                        <button
                          onClick={() => {
                            playSound("click");
                            setShowThreeDotMenu(false);
                            onLogout();
                          }}
                          className="w-full text-left px-2.5 py-2 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 flex items-center gap-2.5 text-[11px] font-bold transition-all border border-red-500/10 mt-1"
                        >
                          <LogOut className="w-4 h-4 text-red-500" />
                          <span>Exit Admin</span>
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Search bar & Category Filters */}
          <div className="flex flex-col lg:flex-row items-center gap-3 flex-1 max-w-2xl md:mx-6">
            
            {/* Search Input */}
            <div className="relative w-full">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4.5 h-4.5 text-slate-400 dark:text-slate-500" />
              <input
                id="navbar-search-input"
                type="text"
                placeholder="Search by title, video/image, or #hashtag..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onFocus={onSearchFocus}
                onClick={onSearchFocus}
                className="w-full pl-10 pr-4 py-2 rounded-xl text-sm border bg-slate-50 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 dark:focus:ring-indigo-400/30 transition-all"
              />
              {searchQuery && (
                <button
                  id="clear-search-btn"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 font-medium"
                >
                  Clear
                </button>
              )}
            </div>

            {/* Category Filter Pills (Include Text Category) */}
            <div className="flex gap-1.5 p-1 bg-slate-100 dark:bg-slate-900 rounded-xl w-full lg:w-auto overflow-x-auto scrollbar-none whitespace-nowrap justify-start md:justify-around lg:justify-start">
              <button
                id="filter-category-all"
                onClick={() => setSelectedCategory("all")}
                className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold tracking-wide transition-all shrink-0 ${
                  selectedCategory === "all"
                    ? "bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-xs"
                    : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                }`}
              >
                <Grid className="w-3.5 h-3.5" />
                All
              </button>
              <button
                id="filter-category-video"
                onClick={() => setSelectedCategory("video")}
                className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold tracking-wide transition-all shrink-0 ${
                  selectedCategory === "video"
                    ? "bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-xs"
                    : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                }`}
              >
                <Video className="w-3.5 h-3.5" />
                <span>Videos</span>
                {unreadCategoryCounts.video > 0 && (
                  <span className="ml-1 px-1.5 py-0.5 text-[8px] font-black bg-rose-500 text-white rounded-full leading-none animate-pulse">
                    {unreadCategoryCounts.video}
                  </span>
                )}
              </button>
              <button
                id="filter-category-image"
                onClick={() => setSelectedCategory("image")}
                className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold tracking-wide transition-all shrink-0 ${
                  selectedCategory === "image"
                    ? "bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-xs"
                    : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                }`}
              >
                <Image className="w-3.5 h-3.5" />
                <span>Images</span>
                {unreadCategoryCounts.image > 0 && (
                  <span className="ml-1 px-1.5 py-0.5 text-[8px] font-black bg-rose-500 text-white rounded-full leading-none animate-pulse">
                    {unreadCategoryCounts.image}
                  </span>
                )}
              </button>
              <button
                id="filter-category-text"
                onClick={() => setSelectedCategory("text")}
                className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold tracking-wide transition-all shrink-0 ${
                  selectedCategory === "text"
                    ? "bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-xs"
                    : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Text</span>
                {unreadCategoryCounts.text > 0 && (
                  <span className="ml-1 px-1.5 py-0.5 text-[8px] font-black bg-rose-500 text-white rounded-full leading-none animate-pulse">
                    {unreadCategoryCounts.text}
                  </span>
                )}
              </button>
              <button
                id="filter-category-voice"
                onClick={() => setSelectedCategory("voice")}
                className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold tracking-wide transition-all shrink-0 ${
                  selectedCategory === "voice"
                    ? "bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-xs"
                    : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                }`}
              >
                <Mic className="w-3.5 h-3.5" />
                <span>Voice</span>
                {unreadCategoryCounts.voice > 0 && (
                  <span className="ml-1 px-1.5 py-0.5 text-[8px] font-black bg-rose-500 text-white rounded-full leading-none animate-pulse">
                    {unreadCategoryCounts.voice}
                  </span>
                )}
              </button>
              <button
                id="filter-category-liked"
                onClick={() => setSelectedCategory("liked")}
                className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold tracking-wide transition-all shrink-0 ${
                  selectedCategory === "liked"
                    ? "bg-rose-500/10 text-rose-600 dark:text-rose-400 shadow-xs border border-rose-500/20"
                    : "text-slate-500 dark:text-slate-400 hover:text-rose-500 dark:hover:text-rose-400"
                }`}
              >
                <Heart className={`w-3.5 h-3.5 ${selectedCategory === "liked" ? "fill-rose-500" : ""}`} />
                Liked
              </button>
            </div>
          </div>

          {/* Desktop Right Settings & Mode Toggle */}
          <div className="hidden md:flex items-center gap-3">
            <button
              onClick={() => {
                playSound("click");
                setCurrentView("feed");
              }}
              className={`px-3.5 py-2 rounded-xl transition-all border flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider cursor-pointer ${
                currentView === "feed" 
                  ? "bg-indigo-600 border-indigo-600 text-white shadow-md shadow-indigo-600/25" 
                  : "border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
              title="Home Feed"
            >
              <Home className="w-4 h-4" />
              <span>Home</span>
            </button>

            {isEighteenPlusUnlocked && (
              <button
                onClick={() => {
                  playSound("click");
                  setCurrentView("eighteen_plus");
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-black tracking-widest uppercase transition-all border flex items-center gap-2 animate-pulse cursor-pointer ${
                  currentView === "eighteen_plus"
                    ? "bg-rose-600 border-rose-600 text-white shadow-lg shadow-rose-600/40"
                    : "border-rose-500/30 bg-rose-950/10 text-rose-500 hover:bg-rose-950/30"
                }`}
                title="18+ Live Section"
              >
                <Flame className="w-4 h-4 text-rose-500 fill-rose-500" />
                <span>18+ Live</span>
              </button>
            )}

            {/* Desktop Notification Bell Dropdown */}
            <div className="relative">
              <button
                onClick={() => {
                  playSound("click");
                  setShowBellMenu(!showBellMenu);
                  setShowThreeDotMenu(false);
                }}
                className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 hover:bg-slate-100 dark:hover:bg-slate-800/80 text-slate-700 dark:text-slate-300 flex items-center justify-center cursor-pointer transition-all relative"
                title="Notifications"
              >
                <Bell className="w-4.5 h-4.5" />
                {unreadNotificationsCount > 0 && (
                  <span className="absolute -top-1 -right-1 bg-red-500 text-white text-[9px] font-black px-1.5 py-0.5 rounded-full leading-none animate-bounce">
                    {unreadNotificationsCount}
                  </span>
                )}
              </button>
              
              {showBellMenu && (
                <>
                  <div className="fixed inset-0 z-45" onClick={() => setShowBellMenu(false)} />
                  <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 shadow-xl z-50 overflow-hidden text-slate-700 dark:text-slate-300 animate-fade-in max-h-96 flex flex-col">
                    <div className="p-3 bg-slate-50 dark:bg-slate-900 border-b border-slate-100 dark:border-slate-800/60 flex items-center justify-between">
                      <span className="text-xs font-extrabold tracking-wide uppercase">Activity Log</span>
                      {unreadNotificationsCount > 0 && (
                        <button
                          onClick={() => {
                            onMarkAllNotificationsRead?.();
                          }}
                          className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer bg-transparent border-none"
                        >
                          Mark all as read
                        </button>
                      )}
                    </div>
                    <div className="overflow-y-auto flex-1 divide-y divide-slate-100 dark:divide-slate-800/40">
                      {notifications.length > 0 ? (
                        notifications.map((n) => {
                          return (
                            <div
                              key={n.id}
                              onClick={() => {
                                onNotificationClick?.(n.id);
                                setShowBellMenu(false);
                              }}
                              className="p-3 text-left hover:bg-slate-50 dark:hover:bg-slate-900/60 cursor-pointer transition-all flex items-start gap-2.5 text-xs"
                            >
                              <span className="text-base shrink-0 mt-0.5">
                                {n.type === "post" ? "🎬" : n.type === "guestbook" ? "📝" : n.type === "message" ? "💬" : "⚙️"}
                              </span>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 truncate">{n.title}</span>
                                  <span className="text-[8px] text-slate-400 dark:text-slate-500 shrink-0 font-mono">
                                    {new Date(n.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                  </span>
                                </div>
                                <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 line-clamp-2 leading-relaxed">
                                  {n.message}
                                </p>
                              </div>
                            </div>
                          );
                        })
                      ) : (
                        <div className="p-8 text-center text-slate-400 dark:text-slate-500 flex flex-col items-center justify-center gap-2">
                          <Bell className="w-8 h-8 opacity-40 animate-pulse" />
                          <span className="text-xs font-semibold">No notifications</span>
                        </div>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Desktop 3-Dot Dropdown */}
            <div className="relative">
              <button
                onClick={() => {
                  playSound("click");
                  setShowThreeDotMenu(!showThreeDotMenu);
                  setShowBellMenu(false);
                }}
                className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 hover:bg-slate-100 dark:hover:bg-slate-800/80 text-slate-700 dark:text-slate-300 flex items-center justify-center cursor-pointer transition-all"
                title="More Actions"
              >
                <MoreVertical className="w-5 h-5" />
              </button>
              
              {showThreeDotMenu && (
                <>
                  <div className="fixed inset-0 z-45" onClick={() => setShowThreeDotMenu(false)} />
                  <div className="absolute right-0 mt-2 w-56 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 shadow-xl z-50 p-2 py-2.5 flex flex-col gap-1 text-slate-700 dark:text-slate-300 animate-fade-in">
                    <button
                      onClick={() => {
                        playSound("click");
                        setShowThreeDotMenu(false);
                        onAuthClick();
                      }}
                      className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-900 flex items-center gap-3 text-xs font-semibold tracking-wide transition-all"
                    >
                      {currentUserProfile ? (
                        <>
                          <img
                            src={currentUserProfile.photoUrl || "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=100&q=80"}
                            alt={currentUserProfile.name}
                            className="w-6 h-6 rounded-full object-cover shrink-0"
                          />
                          <span className="truncate">@{currentUserProfile.username}</span>
                        </>
                      ) : (
                        <>
                          <User className="w-4.5 h-4.5 text-indigo-500" />
                          <span>Join Fanpage</span>
                        </>
                      )}
                    </button>

                    <button
                      onClick={() => {
                        playSound("click");
                        toggleDarkMode();
                      }}
                      className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-900 flex items-center gap-3 text-xs font-semibold tracking-wide transition-all"
                    >
                      {darkMode ? (
                        <>
                          <Sun className="w-4.5 h-4.5 text-amber-500" />
                          <span>Light Mode</span>
                        </>
                      ) : (
                        <>
                          <Moon className="w-4.5 h-4.5 text-slate-500" />
                          <span>Dark Mode</span>
                        </>
                      )}
                    </button>

                    <button
                      onClick={() => {
                        playSound("click");
                        setShowThreeDotMenu(false);
                        setCurrentView("settings");
                      }}
                      className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-900 flex items-center gap-3 text-xs font-semibold tracking-wide transition-all"
                    >
                      <Settings className="w-4.5 h-4.5 text-indigo-500" />
                      <span>App Settings</span>
                    </button>

                    {isAdmin && (
                      <button
                        onClick={() => {
                          playSound("click");
                          setShowThreeDotMenu(false);
                          onLogout();
                        }}
                        className="w-full text-left px-3 py-2.5 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 flex items-center gap-3 text-xs font-bold tracking-wide transition-all border border-red-500/10 mt-1"
                      >
                        <LogOut className="w-4.5 h-4.5 text-red-500" />
                        <span>Exit Admin</span>
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>

        </div>
      </div>
    </header>
  );
}
