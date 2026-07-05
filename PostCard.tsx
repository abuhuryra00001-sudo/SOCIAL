import React, { useState, useRef } from "react";
import { Play, Pause, Heart, Eye, EyeOff, Download, Maximize2, MessageSquare, Send, Film, Image as ImageIcon, Share2, BadgeCheck, Check, ExternalLink, Mic, Square, Volume2, Trash2, BarChart3, TrendingUp, Sparkles, Smartphone, AlertCircle, FolderOpen, HelpCircle, Info, RefreshCw, Clock, Lock } from "lucide-react";
import { Post, AdminSettings } from "../types";
import VerifiedTick from "./VerifiedTick";
import { db } from "../firebase";
import { doc, updateDoc } from "firebase/firestore";

import { triggerDownload, getYouTubeId, getGoogleDriveId, getVimeoId } from "../utils";
import { motion, AnimatePresence } from "motion/react";
import { playSound } from "../utils/sound";

interface PostCardProps {
  key?: string;
  post: Post;
  onLike: (id: string) => void;
  onView: (id: string) => void;
  onAddComment: (postId: string, comment: string) => void;
  onDeleteComment?: (postId: string, comment: string) => void;
  onShare?: (id: string) => void;
  isAdmin?: boolean;
  isLiked: boolean;
  onHashtagClick?: (tag: string) => void;
  adminSettings?: AdminSettings;
  onProfileClick?: () => void;
  onCheckBlockedFeature?: (featureId: string, label: string) => boolean;
}

export default function PostCard({
  post,
  onLike,
  onView,
  onAddComment,
  onDeleteComment,
  onShare,
  isAdmin = false,
  isLiked,
  onHashtagClick,
  adminSettings,
  onProfileClick,
  onCheckBlockedFeature,
}: PostCardProps) {
  const adminName = adminSettings?.adminName || "huryra";
  const adminPhotoUrl = adminSettings?.adminPhotoUrl || "/src/assets/images/admin_profile_1782843481496.jpg";
  const tickStyle = adminSettings?.tickStyle || "neon";
  
  // Real-time ticking state for premiere countdown and custom toggles
  const [currentTime, setCurrentTime] = useState(Date.now());
  const [isPlaying, setIsPlaying] = useState(false);
  const [showVideoPopup, setShowVideoPopup] = useState(false);
  const [videoAspectRatio, setVideoAspectRatio] = useState<"16:9" | "9:16">("16:9");
  const [drivePlayMode, setDrivePlayMode] = useState<"stream" | "iframe">("stream");
  const [useClassicEmbed, setUseClassicEmbed] = useState(false);
  const [videoLoadError, setVideoLoadError] = useState(false);
  const [videoIsLoading, setVideoIsLoading] = useState(true);
  const [showLightbox, setShowLightbox] = useState(false);
  const [showComments, setShowComments] = useState(false);
  const [showAdminDashboard, setShowAdminDashboard] = useState(false);
  const [newComment, setNewComment] = useState("");
  const [copied, setCopied] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  // Premiere Countdown Clock Ticker
  React.useEffect(() => {
    if (post.premiereTime && post.premiereTime > currentTime) {
      const interval = setInterval(() => {
        setCurrentTime(Date.now());
      }, 1000);
      return () => clearInterval(interval);
    }
  }, [post.premiereTime]);

  // Action to hide/unhide post in Firestore directly
  const handleToggleHide = async (e: React.MouseEvent) => {
    e.stopPropagation();
    playSound("click");
    try {
      const postRef = doc(db, "posts", post.id);
      await updateDoc(postRef, {
        isHidden: !post.isHidden
      });
    } catch (err) {
      console.error("Error toggling hide status:", err);
    }
  };

  // Local device file player states for bulletproof resilience inside iframe
  const [localVideoUrl, setLocalVideoUrl] = useState<string | null>(null);
  const [localVideoName, setLocalVideoName] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Custom premium player overlay state and ref
  const [popupVideoPlaying, setPopupVideoPlaying] = useState(false);
  const popupVideoRef = useRef<HTMLVideoElement>(null);

  const togglePopupPlay = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (popupVideoRef.current) {
      if (popupVideoRef.current.paused) {
        popupVideoRef.current.play()
          .then(() => setPopupVideoPlaying(true))
          .catch((err) => {
            console.warn("Popup video play blocked, falling back to muted autoplay:", err);
            if (popupVideoRef.current) {
              popupVideoRef.current.muted = true;
              popupVideoRef.current.play()
                .then(() => setPopupVideoPlaying(true))
                .catch((e2) => console.error("Muted popup play also blocked:", e2));
            }
          });
      } else {
        popupVideoRef.current.pause();
        setPopupVideoPlaying(false);
      }
    }
  };

  React.useEffect(() => {
    if (showVideoPopup) {
      const timer = setTimeout(() => {
        if (popupVideoRef.current) {
          popupVideoRef.current.play()
            .then(() => setPopupVideoPlaying(true))
            .catch((err) => {
              console.warn("Autoplay blocked on modal open:", err);
              setPopupVideoPlaying(false);
            });
        }
      }, 200);
      return () => clearTimeout(timer);
    } else {
      setPopupVideoPlaying(false);
    }
  }, [showVideoPopup, localVideoUrl]);

  const handleLocalFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      playSound("click");
      if (localVideoUrl) {
        URL.revokeObjectURL(localVideoUrl);
      }
      const fileUrl = URL.createObjectURL(file);
      setLocalVideoUrl(fileUrl);
      setLocalVideoName(file.name);
      setVideoLoadError(false);
      setVideoIsLoading(false);
    }
  };

  const closeVideoPopup = () => {
    setShowVideoPopup(false);
    if (localVideoUrl) {
      URL.revokeObjectURL(localVideoUrl);
      setLocalVideoUrl(null);
      setLocalVideoName(null);
    }
  };

  // User Voice Comment States
  const [commentIsRecording, setCommentIsRecording] = useState(false);
  const [commentIsPaused, setCommentIsPaused] = useState(false);
  const [commentDuration, setCommentDuration] = useState(0);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const commentMediaRecorderRef = useRef<MediaRecorder | null>(null);
  const commentAudioChunksRef = useRef<Blob[]>([]);
  const commentIntervalRef = useRef<any>(null);

  // View & Like animation states
  const [isViewed, setIsViewed] = useState(() => {
    try {
      const saved = localStorage.getItem("farhan_viewed_posts");
      const list = saved ? JSON.parse(saved) : [];
      return list.includes(post.id);
    } catch {
      return false;
    }
  });
  const [isViewAnimating, setIsViewAnimating] = useState(false);
  const [isLikeAnimating, setIsLikeAnimating] = useState(false);

  // Trigger view securely once
  const triggerView = () => {
    if (!isViewed) {
      setIsViewed(true);
      setIsViewAnimating(true);
      setTimeout(() => setIsViewAnimating(false), 1200);
      onView(post.id);
      
      try {
        const saved = localStorage.getItem("farhan_viewed_posts");
        const list = saved ? JSON.parse(saved) : [];
        if (!list.includes(post.id)) {
          list.push(post.id);
          localStorage.setItem("farhan_viewed_posts", JSON.stringify(list));
        }
      } catch (err) {
        console.error("Error saving viewed posts state:", err);
      }
    }
  };

  React.useEffect(() => {
    return () => {
      if (commentIntervalRef.current) {
        clearInterval(commentIntervalRef.current);
      }
    };
  }, []);

  const startCommentRecording = async () => {
    if (onCheckBlockedFeature?.("voice_msg", "Recording & Voice Notes")) {
      return;
    }
    try {
      setVoiceError(null);
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      commentAudioChunksRef.current = [];
      const mediaRecorder = new MediaRecorder(stream);
      commentMediaRecorderRef.current = mediaRecorder;

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          commentAudioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = () => {
        if (commentAudioChunksRef.current.length > 0) {
          const audioBlob = new Blob(commentAudioChunksRef.current, { type: "audio/webm" });
          
          const reader = new FileReader();
          reader.readAsDataURL(audioBlob);
          reader.onloadend = () => {
            const base64data = reader.result as string;
            onAddComment(post.id, `[VOICE]:${base64data}`);
          };
        }

        stream.getTracks().forEach((track) => track.stop());
      };

      mediaRecorder.start();
      setCommentIsRecording(true);
      setCommentIsPaused(false);
      setCommentDuration(0);

      commentIntervalRef.current = setInterval(() => {
        if (commentMediaRecorderRef.current && commentMediaRecorderRef.current.state === "recording") {
          setCommentDuration((prev) => prev + 1);
        }
      }, 1000);
    } catch (err) {
      console.error("Microphone access failed:", err);
      setVoiceError("Microphone permission denied or not supported.");
    }
  };

  const pauseCommentRecording = () => {
    if (commentMediaRecorderRef.current && commentMediaRecorderRef.current.state === "recording") {
      commentMediaRecorderRef.current.pause();
      setCommentIsPaused(true);
    }
  };

  const resumeCommentRecording = () => {
    if (commentMediaRecorderRef.current && commentMediaRecorderRef.current.state === "paused") {
      commentMediaRecorderRef.current.resume();
      setCommentIsPaused(false);
    }
  };

  const stopCommentRecording = () => {
    if (commentMediaRecorderRef.current && (commentIsRecording || commentIsPaused)) {
      commentMediaRecorderRef.current.stop();
      setCommentIsRecording(false);
      setCommentIsPaused(false);
      if (commentIntervalRef.current) {
        clearInterval(commentIntervalRef.current);
      }
    }
  };

  const resetCommentRecording = () => {
    if (commentMediaRecorderRef.current) {
      try {
        // Clear chunks so onstop does not upload
        commentAudioChunksRef.current = [];
        commentMediaRecorderRef.current.stop();
      } catch (e) {}
    }
    setCommentIsRecording(false);
    setCommentIsPaused(false);
    setCommentDuration(0);
    if (commentIntervalRef.current) {
      clearInterval(commentIntervalRef.current);
    }
  };

  const handlePlayClick = () => {
    playSound("click");
    setVideoLoadError(false);
    setUseClassicEmbed(false);
    setVideoIsLoading(true);
    if (localVideoUrl) {
      URL.revokeObjectURL(localVideoUrl);
      setLocalVideoUrl(null);
      setLocalVideoName(null);
    }
    // Pre-select aspect ratio based on post.aspectRatio if available, default to "16:9"
    const initialRatio = post.aspectRatio === "9:16" ? "9:16" : "16:9";
    setVideoAspectRatio(initialRatio);
    setShowVideoPopup(true);
    triggerView();
  };

  const handleImageClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    setShowLightbox(true);
    triggerView();
  };

  const handleLikeClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    
    if (onCheckBlockedFeature?.("like_post", "Reaction & Like System")) {
      return;
    }
    
    // Only animate if transitioning from unliked to liked
    if (!isLiked) {
      playSound("like");
      setIsLikeAnimating(true);
      setTimeout(() => setIsLikeAnimating(false), 1200);
    } else {
      playSound("click");
    }
    
    onLike(post.id);
  };

  const handleDownloadClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!post.url) return;
    if ((post.isEighteenPlus && !isAdmin) || (isPremiereLocked && !isAdmin)) {
      playSound("error");
      return;
    }
    triggerDownload(post.url, `${post.title.replace(/\s+/g, "_")}_typing_master_post`);
  };

  const handleShareClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (post.isEighteenPlus && !isAdmin) {
      playSound("error");
      return;
    }
    const shareUrl = `${window.location.origin}/#post-${post.id}`;
    const shareText = `Check out this on Social xx: "${post.title}"`;
    
    if (navigator.share) {
      navigator.share({
        title: "Social xx",
        text: shareText,
        url: shareUrl,
      })
      .then(() => {
        onShare?.(post.id);
      })
      .catch(() => {
        // Fallback to clipboard if share cancelled/unsupported
        navigator.clipboard.writeText(shareUrl);
        setCopied(true);
        onShare?.(post.id);
        setTimeout(() => setCopied(false), 2000);
      });
    } else {
      navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      onShare?.(post.id);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleCommentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (onCheckBlockedFeature?.("post_comment", "Commenting & View System")) {
      return;
    }
    if (!newComment.trim()) return;
    playSound("comment");
    onAddComment(post.id, newComment.trim());
    setNewComment("");
  };

  const handleCardClick = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    // Do not trigger view if clicking buttons, links, comments, video controls, audio controls, input fields, tags, etc.
    if (
      target.closest("button") ||
      target.closest("a") ||
      target.closest("input") ||
      target.closest("form") ||
      target.closest("audio") ||
      target.closest("iframe") ||
      target.closest(".lightbox-content")
    ) {
      return;
    }
    
    if (isAdmin) {
      setShowAdminDashboard(true);
    } else {
      triggerView();
    }
  };

  // Extract third party ids
  const ytId = getYouTubeId(post.url || post.embedUrl || "");
  const driveId = getGoogleDriveId(post.url || post.embedUrl || "");
  const vimeoId = getVimeoId(post.url || post.embedUrl || "");

  // Determine video thumbnail fallback
  let thumbnailSrc = "";
  if (post.category === "image" && post.embedUrl) {
    thumbnailSrc = post.embedUrl;
  } else if (ytId) {
    thumbnailSrc = `https://img.youtube.com/vi/${ytId}/hqdefault.jpg`;
  } else if (driveId) {
    thumbnailSrc = `https://lh3.googleusercontent.com/d/${driveId}`;
  } else if (vimeoId) {
    thumbnailSrc = "https://images.unsplash.com/photo-1536440136628-849c177e76a1?w=600&auto=format&fit=crop&q=60";
  }

  const isPremiereLocked = !!(post.premiereTime && currentTime < post.premiereTime);
  const msRemaining = post.premiereTime ? Math.max(0, post.premiereTime - currentTime) : 0;
  
  const days = Math.floor(msRemaining / (24 * 60 * 60 * 1000));
  const hours = Math.floor((msRemaining % (24 * 60 * 60 * 1000)) / (60 * 60 * 1000));
  const minutes = Math.floor((msRemaining % (60 * 60 * 1000)) / (60 * 1000));
  const seconds = Math.floor((msRemaining % (60 * 1000)) / 1000);

  const isLandscape = post.aspectRatio === "16:9";
  const aspectClass = isLandscape 
    ? "aspect-video w-full" 
    : "aspect-[9/16] w-full";

  return (
    <>
      <motion.div
        layout
        id={`post-card-${post.id}`}
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95 }}
        transition={{ duration: 0.35, ease: "easeOut" }}
        onClick={handleCardClick}
        className={`group relative flex flex-col overflow-hidden rounded-2xl bg-white dark:bg-slate-900 border ${
          post.isHidden && isAdmin 
            ? "border-rose-400 dark:border-rose-900/60 shadow-rose-100 dark:shadow-rose-950/20 shadow-md" 
            : "border-slate-100 dark:border-slate-800 hover:border-indigo-100 dark:hover:border-indigo-900/40 shadow-sm"
        } hover:shadow-xl transition-all duration-300`}
      >
        {/* Unified Instagram-style Top Header */}
        <div className="flex items-center justify-between p-3.5 bg-white dark:bg-slate-900 border-b border-slate-100 dark:border-slate-800/80 shrink-0">
          <div 
            className="flex items-center gap-2.5 cursor-pointer group/avatar hover:opacity-85 transition-opacity"
            onClick={(e) => {
              e.stopPropagation();
              onProfileClick?.();
            }}
          >
            <div className="w-8.5 h-8.5 rounded-full overflow-hidden border border-slate-100 dark:border-slate-800 shadow-md select-none shrink-0 bg-slate-100 dark:bg-slate-850 flex items-center justify-center">
              <img 
                src={adminPhotoUrl} 
                className="w-full h-full object-cover group-hover/avatar:scale-105 transition-transform duration-300" 
                alt={adminName} 
                referrerPolicy="no-referrer"
                onError={(e) => {
                  (e.target as HTMLImageElement).src = "/src/assets/images/admin_profile_1782843481496.jpg";
                }}
              />
            </div>
            <div className="flex flex-col">
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-xs text-slate-800 dark:text-slate-100 tracking-tight group-hover/avatar:text-indigo-600 dark:group-hover/avatar:text-indigo-400 transition-colors">{adminName}</span>
                
                {/* Dynamic Verified Tick style selected by admin */}
                <VerifiedTick styleName={tickStyle} />
              </div>
              <span className="text-[9px] text-slate-400 dark:text-slate-500 font-mono tracking-wide">Verified Publisher</span>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            {post.isHidden && isAdmin && (
              <span className="text-[8px] bg-rose-500/10 text-rose-600 dark:text-rose-400 font-extrabold px-1.5 py-0.5 rounded border border-rose-500/25 animate-pulse shrink-0">
                HIDDEN
              </span>
            )}
            {isAdmin && (
              <button
                type="button"
                onClick={handleToggleHide}
                className={`p-1 rounded-md transition-all cursor-pointer border-none scale-100 hover:scale-105 active:scale-95 shrink-0 ${
                  post.isHidden 
                    ? "bg-rose-500/20 text-rose-600 dark:text-rose-400" 
                    : "bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/20"
                }`}
                title={post.isHidden ? "Unhide Post" : "Hide Post"}
              >
                {post.isHidden ? <EyeOff className="w-3.5 h-3.5 text-rose-500" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            )}
            {isAdmin && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowAdminDashboard(true);
                }}
                className="text-[9px] bg-amber-500 hover:bg-amber-600 text-white font-extrabold px-2 py-0.5 rounded-md flex items-center gap-1 shadow-xs transition-all cursor-pointer border-none scale-100 hover:scale-105 active:scale-95 animate-pulse shrink-0"
                title="Open Admin Analytics Dashboard"
              >
                <BarChart3 className="w-2.5 h-2.5" />
                ADMIN
              </button>
            )}
            {post.aspectRatio && (post.category === "video" || post.category === "image") && (
              <span className="text-[9px] bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 font-mono px-2 py-0.5 rounded-md shrink-0">
                {post.aspectRatio}
              </span>
            )}
            <span className="text-[9px] bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 font-bold px-2 py-0.5 rounded-md uppercase tracking-wider shrink-0">
              {post.category}
            </span>
          </div>
        </div>

        {/* Media Container for Video or Image */}
        {post.category !== "text" && post.category !== "voice" ? (
          <div className={`relative ${aspectClass} overflow-hidden bg-slate-900 dark:bg-slate-950 shrink-0`}>
            {post.category === "video" ? (
              <div 
                className="relative w-full h-full group/video bg-slate-950"
                onClick={(e) => {
                  e.stopPropagation();
                  if (!isPremiereLocked) {
                    handlePlayClick();
                  }
                }}
              >
                {thumbnailSrc ? (
                  <img
                    src={thumbnailSrc}
                    alt={post.title}
                    className={`absolute inset-0 w-full h-full object-cover transition-transform duration-500 ${
                      isPremiereLocked 
                        ? "blur-2xl brightness-50 contrast-125 saturate-150 scale-105 pointer-events-none" 
                        : "group-hover/video:scale-103 brightness-75 group-hover/video:brightness-90 pointer-events-none"
                    }`}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      const currentSrc = e.currentTarget.src;
                      const driveId = post.url ? getGoogleDriveId(post.url) : (post.embedUrl ? getGoogleDriveId(post.embedUrl) : null);
                      const ucUrl = driveId ? `https://drive.google.com/uc?export=download&id=${driveId}` : null;
                      if (ucUrl && currentSrc !== ucUrl) {
                        e.currentTarget.src = ucUrl;
                      } else {
                        e.currentTarget.style.display = "none";
                      }
                    }}
                  />
                ) : (
                  <div className="absolute inset-0 bg-gradient-to-br from-indigo-950/20 to-slate-950 pointer-events-none" />
                )}
                
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-transparent to-slate-950/30 pointer-events-none" />
                
                <div className="absolute top-3 left-3 flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold tracking-wider uppercase bg-slate-950/60 backdrop-blur-md text-indigo-300 border border-indigo-500/20 pointer-events-none">
                  <Film className="w-3 h-3" />
                  Video
                </div>

                <div className="absolute top-3 right-3 flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold tracking-wider bg-slate-950/60 backdrop-blur-md text-slate-300 border border-slate-800 pointer-events-none">
                  {post.aspectRatio}
                </div>

                {isPremiereLocked ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-white z-10 p-4 text-center space-y-2 bg-slate-950/40 backdrop-blur-sm">
                    <div className="w-12 h-12 rounded-full bg-slate-800/80 text-amber-400 border border-slate-700 flex items-center justify-center animate-pulse shadow-lg">
                      <Film className="w-5 h-5" />
                    </div>
                    <span className="text-[10px] font-mono tracking-widest uppercase text-amber-400 font-extrabold bg-slate-950/80 px-2.5 py-1 rounded border border-amber-500/20 shadow-md">
                      Premiere Video Blur
                    </span>
                  </div>
                ) : (
                  <button
                    id={`play-btn-${post.id}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      handlePlayClick();
                    }}
                    className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-14 h-14 rounded-full flex items-center justify-center bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg hover:shadow-indigo-600/30 scale-95 group-hover/video:scale-100 hover:scale-105 transition-all duration-300 cursor-pointer z-10"
                    title="Play Video"
                  >
                    <Play className="w-6 h-6 fill-current ml-1" />
                  </button>
                )}
              </div>
            ) : (
              <div className="relative w-full h-full group/img cursor-pointer" onClick={isPremiereLocked ? undefined : handleImageClick}>
                {post.embedUrl ? (
                  <img
                    src={post.embedUrl}
                    alt={post.title}
                    className={`w-full h-full object-cover transition-transform duration-500 ${
                      isPremiereLocked 
                        ? "blur-2xl brightness-50 contrast-125 saturate-150 pointer-events-none" 
                        : "group-hover/img:scale-103 brightness-95 group-hover/img:brightness-100 pointer-events-none"
                    }`}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      const currentSrc = e.currentTarget.src;
                      const driveId = post.url ? getGoogleDriveId(post.url) : (post.embedUrl ? getGoogleDriveId(post.embedUrl) : null);
                      const ucUrl = driveId ? `https://drive.google.com/uc?export=download&id=${driveId}` : null;
                      if (ucUrl && currentSrc !== ucUrl) {
                        e.currentTarget.src = ucUrl;
                      }
                    }}
                  />
                ) : null}

                {isPremiereLocked && (
                  <div className="absolute inset-0 bg-blue-950/60 mix-blend-color flex flex-col items-center justify-center" />
                )}

                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-transparent to-slate-950/30 opacity-60 group-hover/img:opacity-40 transition-opacity pointer-events-none" />

                <div className="absolute top-3 left-3 flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold tracking-wider uppercase bg-slate-950/60 backdrop-blur-md text-emerald-300 border border-emerald-500/20 pointer-events-none">
                  <ImageIcon className="w-3 h-3" />
                  Image
                </div>

                <div className="absolute top-3 right-3 flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold tracking-wider bg-slate-950/60 backdrop-blur-md text-slate-300 border border-slate-800 pointer-events-none">
                  {post.aspectRatio}
                </div>

                {isPremiereLocked ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-white z-10 p-4 text-center space-y-2 bg-blue-950/40">
                    <div className="w-11 h-11 rounded-full bg-blue-500/20 text-blue-300 border border-blue-500/30 flex items-center justify-center animate-pulse shadow-lg">
                      <ImageIcon className="w-5 h-5" />
                    </div>
                    <span className="text-[10px] font-mono tracking-widest uppercase text-blue-300 font-extrabold bg-blue-950/80 px-2.5 py-1 rounded border border-blue-500/20 shadow-md">
                      Premiere Blue Image
                    </span>
                  </div>
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover/img:opacity-100 transition-opacity duration-300 pointer-events-none">
                    <div className="p-3 rounded-full bg-white/20 backdrop-blur-md border border-white/30 text-white shadow-xl">
                      <Maximize2 className="w-5 h-5" />
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : post.category === "voice" ? (
          /* Custom Premium Voice Note Player publication card */
          <div className="p-5 bg-gradient-to-br from-indigo-50/50 to-purple-50/30 dark:from-indigo-950/25 dark:to-slate-950 shrink-0 flex flex-col items-center justify-center min-h-[140px] relative overflow-hidden">
            {/* Soft decorative background pulse rings */}
            <div className="absolute w-36 h-36 rounded-full bg-indigo-500/5 dark:bg-indigo-400/5 animate-pulse" />
            <div className="absolute w-20 h-20 rounded-full bg-purple-500/5 dark:bg-purple-400/5 animate-ping duration-2000" />
            
            <div className="z-10 flex flex-col items-center space-y-3.5 w-full">
              {/* Pulsing micro icon */}
              <div className={`w-11 h-11 rounded-full ${isPremiereLocked ? "bg-slate-300 dark:bg-slate-800 text-slate-500" : "bg-indigo-600 dark:bg-indigo-500 text-white"} flex items-center justify-center shadow-md shadow-indigo-600/20`}>
                <Mic className={`w-4.5 h-4.5 ${isPremiereLocked ? "" : "animate-pulse"}`} />
              </div>
              
              {isPremiereLocked ? (
                <div className="text-center z-10">
                  <span className="text-[10px] font-mono tracking-widest uppercase text-indigo-500 dark:text-indigo-400 font-extrabold bg-indigo-50 dark:bg-indigo-950/40 px-2.5 py-1 rounded border border-indigo-500/20">
                    Voice Note Locked
                  </span>
                </div>
              ) : (
                /* HTML5 audio tag styled cleanly */
                <div className="w-full max-w-xs pt-0.5">
                  <audio
                    src={post.embedUrl}
                    controls
                    className="w-full h-8 shadow-sm rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    onPlay={triggerView}
                  />
                </div>
              )}
            </div>
          </div>
        ) : (
          /* Premium Text Status Post Design */
          <div className="p-5 bg-gradient-to-br from-indigo-50/50 to-slate-50 dark:from-slate-900/60 dark:to-slate-950 border-b border-slate-100 dark:border-slate-800 shrink-0">
            {isPremiereLocked ? (
              <div className="space-y-2 py-1">
                {/* Redacted skeletal layout */}
                <div className="h-4 bg-slate-200/80 dark:bg-slate-850 rounded-md w-11/12 animate-pulse" />
                <div className="h-4 bg-slate-150 dark:bg-slate-900 rounded-md w-8/12 animate-pulse" />
                <div className="flex items-center gap-1.5 pt-1">
                  <span className="text-[10px] font-mono text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider">
                    Text Locked
                  </span>
                </div>
              </div>
            ) : (
              <p className="text-sm sm:text-base font-medium text-slate-800 dark:text-slate-100 leading-relaxed break-words whitespace-pre-wrap italic">
                "{post.title}"
              </p>
            )}
          </div>
        )}

        {/* Details and Actions Section */}
        <div className="flex flex-col p-4.5 flex-1">
          {isPremiereLocked && (
            <div className="mb-4 p-3 bg-gradient-to-r from-indigo-500/10 via-rose-500/10 to-amber-500/10 dark:from-indigo-500/5 dark:via-rose-500/5 dark:to-amber-500/5 border border-dashed border-rose-500/30 rounded-xl flex flex-col items-center justify-center shadow-xs">
              <div className="flex items-center gap-1.5 text-[10px] font-mono font-black uppercase tracking-widest text-rose-500 dark:text-rose-400">
                <Clock className="w-3.5 h-3.5 text-rose-500 animate-spin" style={{ animationDuration: '6s' }} />
                Premiere Countdown
              </div>
              <div className="flex items-center gap-2.5 mt-2 font-mono text-red-600 dark:text-red-500">
                {days > 0 && (
                  <div className="flex flex-col items-center">
                    <span className="text-sm font-black tracking-tight text-red-600 dark:text-red-500">{days}d</span>
                    <span className="text-[7px] uppercase font-bold text-red-500 dark:text-red-400 leading-none">Days</span>
                  </div>
                )}
                {days > 0 && <span className="text-red-600 dark:text-red-500 font-extrabold text-sm mb-1">:</span>}
                <div className="flex flex-col items-center">
                  <span className="text-sm font-black tracking-tight text-red-600 dark:text-red-500">{String(hours).padStart(2, '0')}h</span>
                  <span className="text-[7px] uppercase font-bold text-red-500 dark:text-red-400 leading-none">Hours</span>
                </div>
                <span className="text-red-600 dark:text-red-500 font-extrabold text-sm mb-1">:</span>
                <div className="flex flex-col items-center">
                  <span className="text-sm font-black tracking-tight text-red-600 dark:text-red-500">{String(minutes).padStart(2, '0')}m</span>
                  <span className="text-[7px] uppercase font-bold text-red-500 dark:text-red-400 leading-none">Mins</span>
                </div>
                <span className="text-red-600 dark:text-red-500 font-extrabold text-sm mb-1">:</span>
                <div className="flex flex-col items-center">
                  <span className="text-sm font-black tracking-tight text-red-600 dark:text-red-500 animate-pulse">{String(seconds).padStart(2, '0')}s</span>
                  <span className="text-[7px] uppercase font-bold text-red-500 dark:text-red-400 leading-none">Secs</span>
                </div>
              </div>
              <div className="mt-2.5 text-[10px] font-black uppercase tracking-wider text-red-600 dark:text-red-500 text-center animate-pulse">
                Premiere Time: {new Date(post.premiereTime).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' })}
              </div>
            </div>
          )}

          {/* Post title for non-text categories */}
          {post.category !== "text" && (
            <h4 className="font-display font-semibold text-slate-800 dark:text-slate-100 text-sm tracking-tight leading-snug mb-2.5">
              {post.title}
            </h4>
          )}

          {/* Hashtags display for all post categories */}
          {post.hashtags && post.hashtags.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mb-3.5">
              {post.hashtags.map((tag, idx) => (
                <button
                  key={idx}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (onHashtagClick) {
                      onHashtagClick(tag);
                    }
                  }}
                  className="px-2 py-0.5 rounded-md bg-indigo-50/80 hover:bg-indigo-100/80 dark:bg-indigo-950/40 dark:hover:bg-indigo-900/40 text-indigo-600 dark:text-indigo-400 text-[10px] font-bold tracking-wide transition-all cursor-pointer"
                >
                  #{tag.replace(/^#/, "")}
                </button>
              ))}
            </div>
          )}

          <div className="flex-1 min-h-[4px]" />

          {/* INSTAGRAM-STYLE INTERACTIVE ACTIONS BAR (TARTEEB VAR, BIG SIZE) */}
          <div className="flex items-center justify-between border-t border-slate-100 dark:border-slate-800/80 pt-3.5 mt-auto">
            
            {/* Left Action Buttons: Like, Comment, Share */}
            <div className="flex items-center gap-4">
              
              {/* Like Button */}
              <motion.button
                id={`like-btn-${post.id}`}
                onClick={handleLikeClick}
                whileTap={{ scale: 0.8 }}
                whileHover={{ scale: 1.1 }}
                className={`flex items-center gap-1.5 font-bold text-sm cursor-pointer relative transition-colors ${
                  isLiked
                    ? "text-rose-500"
                    : "text-slate-600 hover:text-rose-500 dark:text-slate-300 dark:hover:text-rose-400"
                }`}
                title="Like"
              >
                <motion.div
                  animate={isLikeAnimating ? { scale: [1, 1.6, 1], rotate: [0, -20, 20, 0] } : {}}
                  transition={{ duration: 0.5 }}
                  className="flex items-center justify-center"
                >
                  <Heart className={`w-5 h-5 ${isLiked ? "fill-current" : ""}`} />
                </motion.div>
                <span className="font-mono text-xs">{post.likes}</span>

                <AnimatePresence>
                  {isLikeAnimating && (
                    <motion.span
                      initial={{ opacity: 0, y: 0, scale: 0.8 }}
                      animate={{ opacity: 1, y: -18, scale: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.8, ease: "easeOut" }}
                      className="absolute left-0 -top-4 text-[10px] font-bold text-rose-500 dark:text-rose-400 font-sans pointer-events-none"
                    >
                      +1 Like
                    </motion.span>
                  )}
                </AnimatePresence>
              </motion.button>

              {/* Comment Button (Opens beautiful pop up/modal screen with comments list) */}
              <motion.button
                id={`comments-toggle-${post.id}`}
                onClick={(e) => {
                  e.stopPropagation();
                  if (onCheckBlockedFeature?.("post_comment", "Commenting & View System")) {
                    return;
                  }
                  setShowComments(true);
                  triggerView();
                }}
                whileTap={{ scale: 0.8 }}
                whileHover={{ scale: 1.1 }}
                className="flex items-center gap-1.5 text-slate-600 hover:text-indigo-600 dark:text-slate-300 dark:hover:text-indigo-400 font-bold text-sm cursor-pointer transition-colors"
                title="Comment"
              >
                <MessageSquare className="w-5 h-5" />
                <span className="font-mono text-xs">{post.comments?.length || 0}</span>
              </motion.button>

              {/* Share Button */}
              {!(post.isEighteenPlus && !isAdmin) && (
                <motion.button
                  id={`share-btn-${post.id}`}
                  onClick={handleShareClick}
                  whileTap={{ scale: 0.8 }}
                  whileHover={{ scale: 1.1 }}
                  className="flex items-center gap-1.5 text-slate-600 hover:text-indigo-600 dark:text-slate-300 dark:hover:text-indigo-400 font-bold text-sm cursor-pointer transition-colors relative"
                  title="Share"
                >
                  <motion.div className="flex items-center justify-center">
                    {copied ? <Check className="w-5 h-5 text-green-500" /> : <Share2 className="w-5 h-5" />}
                  </motion.div>
                  
                  {copied && (
                    <span className="absolute -top-8 left-1/2 -translate-x-1/2 bg-slate-950 text-white text-[9px] px-1.5 py-0.5 rounded shadow-md font-sans whitespace-nowrap z-30">
                      Copied!
                    </span>
                  )}
                </motion.button>
              )}

            </div>

            {/* Right Action Buttons: Views, Download */}
            <div className="flex items-center gap-4">
              
              {/* Views section */}
              <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 font-mono text-xs relative" title="Views">
                <motion.div
                  animate={isViewAnimating ? { scale: [1, 1.5, 1], rotate: [0, 15, -15, 0], color: "#6366f1" } : {}}
                  transition={{ duration: 0.8 }}
                  className="flex items-center justify-center"
                >
                  <Eye className="w-5 h-5 text-slate-400 dark:text-slate-500" />
                </motion.div>
                <span className="font-bold">{post.views.toLocaleString()}</span>
                
                <AnimatePresence>
                  {isViewAnimating && (
                    <motion.span
                      initial={{ opacity: 0, y: 0, scale: 0.8 }}
                      animate={{ opacity: 1, y: -18, scale: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.8, ease: "easeOut" }}
                      className="absolute left-0 -top-4 text-[10px] font-bold text-indigo-500 dark:text-indigo-400 font-sans pointer-events-none"
                    >
                      +1 View
                    </motion.span>
                  )}
                </AnimatePresence>
              </div>

              {/* Download Action (Only for image/video) */}
              {post.category !== "text" && post.url && !(post.isEighteenPlus && !isAdmin) && !(isPremiereLocked && !isAdmin) && (
                <motion.button
                  id={`download-btn-${post.id}`}
                  onClick={handleDownloadClick}
                  whileTap={{ scale: 0.8 }}
                  whileHover={{ scale: 1.1 }}
                  className="text-slate-500 hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-400 cursor-pointer transition-colors"
                  title="Download File"
                >
                  <Download className="w-5 h-5" />
                </motion.button>
              )}

            </div>
          </div>

        </div>
      </motion.div>

      {/* BEAUTIFUL SCREEN COMMENTS MODAL POPUP */}
      <AnimatePresence>
        {showComments && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            {/* Overlay backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowComments(false)}
              className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm"
            />

            {/* Modal Body container */}
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              transition={{ type: "spring", duration: 0.4 }}
              className="relative w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-2xl flex flex-col max-h-[85vh] overflow-hidden z-10"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header called Comments */}
              <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-900/50">
                <div className="flex flex-col">
                  <h3 className="text-base font-bold text-slate-950 dark:text-white flex items-center gap-1.5">
                    <MessageSquare className="w-4.5 h-4.5 text-indigo-500" />
                    Comments
                  </h3>
                  <span className="text-[10px] text-slate-400 dark:text-slate-500 font-medium line-clamp-1 mt-0.5">
                    On: "{post.title}"
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowComments(false)}
                  className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer font-bold text-sm"
                >
                  ✕
                </button>
              </div>

              {/* Scrollable Comments List */}
              <div className="flex-1 overflow-y-auto p-5 space-y-3.5 min-h-[180px]">
                {(post.comments && post.comments.length > 0) ? (
                  post.comments.map((comment, i) => {
                    const isVoiceComment = comment.startsWith("[VOICE]:");
                    const voiceUrl = isVoiceComment ? comment.substring(8) : "";
                    
                    return (
                      <div
                        key={i}
                        className="bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 text-xs px-3.5 py-3 rounded-xl border border-slate-100 dark:border-slate-850 break-words font-sans flex items-start justify-between gap-3 group/comment shadow-xs"
                      >
                        <div className="flex-1 min-w-0">
                          {isVoiceComment ? (
                            <div className="flex flex-col space-y-1.5">
                              <span className="text-[9px] font-bold text-indigo-500 uppercase tracking-wide flex items-center gap-1">
                                <Mic className="w-2.5 h-2.5 text-indigo-500 animate-pulse" /> Voice Comment
                              </span>
                              <audio
                                src={voiceUrl}
                                controls
                                className="w-full h-8 rounded mt-1"
                              />
                            </div>
                          ) : (
                            comment
                          )}
                        </div>
                        {isAdmin && onDeleteComment && (
                          <button
                            type="button"
                            onClick={() => onDeleteComment(post.id, comment)}
                            className="text-slate-400 hover:text-rose-500 dark:hover:text-rose-400 p-1.5 rounded-md hover:bg-rose-50 dark:hover:bg-rose-950/20 transition-all cursor-pointer self-center shrink-0"
                            title="Delete comment"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    );
                  })
                ) : (
                  <div className="flex flex-col items-center justify-center py-12 text-center text-slate-400 dark:text-slate-500 space-y-2">
                    <MessageSquare className="w-10 h-10 text-slate-300 dark:text-slate-700" />
                    <p className="text-xs">No comments yet. Be the first to express your thoughts!</p>
                  </div>
                )}
              </div>

              {/* Footer Sticky Comment Input & Voice Note options */}
              <div className="p-4 border-t border-slate-150 dark:border-slate-800 bg-white dark:bg-slate-900/90">
                {voiceError && (
                  <div className="text-[10px] text-rose-500 font-semibold bg-rose-50 dark:bg-rose-950/20 border border-rose-100 dark:border-rose-900/30 px-2.5 py-1.5 rounded-lg flex items-center justify-between mb-2">
                    <span>{voiceError}</span>
                    <button
                      type="button"
                      onClick={() => setVoiceError(null)}
                      className="text-rose-400 hover:text-rose-600 dark:hover:text-rose-300 font-bold ml-1 cursor-pointer"
                    >
                      ×
                    </button>
                  </div>
                )}

                {(commentIsRecording || commentIsPaused) ? (
                  <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-900/50 px-3.5 py-2.5 rounded-xl text-xs">
                    <span className="flex items-center gap-1.5 text-red-600 dark:text-red-400 font-bold animate-pulse">
                      <span className="h-1.5 w-1.5 rounded-full bg-red-600 dark:bg-red-500" />
                      {commentIsPaused ? "Recording Paused" : `Recording Voice (${commentDuration}s)...`}
                    </span>
                    <div className="flex items-center gap-2">
                      {/* Pause / Resume */}
                      {!commentIsPaused ? (
                        <button
                          type="button"
                          onClick={pauseCommentRecording}
                          className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-[10px] font-bold rounded-lg cursor-pointer flex items-center gap-1 transition-all"
                          title="Pause"
                        >
                          <Pause className="w-3 h-3 text-slate-500" />
                          Pause
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={resumeCommentRecording}
                          className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-500 text-white text-[10px] font-bold rounded-lg cursor-pointer flex items-center gap-1 transition-all"
                          title="Resume"
                        >
                          <Mic className="w-3 h-3 text-white animate-pulse" />
                          Resume
                        </button>
                      )}

                      {/* Done */}
                      <button
                        type="button"
                        onClick={stopCommentRecording}
                        className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-extrabold uppercase rounded-lg cursor-pointer flex items-center gap-1 transition-all"
                        title="Finish & Post"
                      >
                        <Check className="w-3.5 h-3.5 text-white" />
                        Done
                      </button>

                      {/* Re-record */}
                      <button
                        type="button"
                        onClick={resetCommentRecording}
                        className="px-2.5 py-1 bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 text-[10px] font-bold rounded-lg cursor-pointer border border-rose-500/10 transition-colors"
                        title="Clear"
                      >
                        Clear
                      </button>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleCommentSubmit} className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Add a public comment..."
                      value={newComment}
                      onChange={(e) => setNewComment(e.target.value)}
                      className="flex-1 px-3.5 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                    />
                    
                    {/* Voice Recording comment option */}
                    <button
                      type="button"
                      onClick={startCommentRecording}
                      className="p-2 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 hover:text-indigo-600 dark:hover:text-indigo-400 rounded-xl transition-colors cursor-pointer"
                      title="Record a voice note"
                    >
                      <Mic className="w-4 h-4" />
                    </button>

                    <button
                      type="submit"
                      disabled={!newComment.trim()}
                      className="p-2 bg-indigo-600 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl hover:bg-indigo-500 transition-colors cursor-pointer shadow-md"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </form>
                )}
              </div>

            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Image Lightbox Modal */}
      {showLightbox && post.category === "image" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/90 backdrop-blur-md">
          
          <div className="absolute inset-0 cursor-pointer" onClick={() => setShowLightbox(false)} />

          <button
            id={`close-lightbox-${post.id}`}
            onClick={() => setShowLightbox(false)}
            className="absolute top-4 right-4 p-2.5 rounded-full bg-slate-900/80 border border-slate-800 text-slate-400 hover:text-slate-100 hover:scale-105 transition-all z-10 cursor-pointer"
          >
            ✕
          </button>

          <div className="relative max-w-4xl max-h-[85vh] z-10 flex flex-col items-center">
            {post.embedUrl ? (
              <img
                src={post.embedUrl}
                alt={post.title}
                className="max-w-full max-h-[75vh] object-contain rounded-xl shadow-2xl border border-slate-800"
                referrerPolicy="no-referrer"
                onError={(e) => {
                  const currentSrc = e.currentTarget.src;
                  const driveId = post.url ? getGoogleDriveId(post.url) : (post.embedUrl ? getGoogleDriveId(post.embedUrl) : null);
                  const ucUrl = driveId ? `https://drive.google.com/uc?export=download&id=${driveId}` : null;
                  if (ucUrl && currentSrc !== ucUrl) {
                    e.currentTarget.src = ucUrl;
                  }
                }}
              />
            ) : null}
            
            <div className="w-full mt-4 text-center px-4">
              <h4 className="font-display font-bold text-white text-lg tracking-tight">{post.title}</h4>
              <div className="flex items-center justify-center gap-4 mt-2">
                {post.aspectRatio && <span className="text-xs text-slate-400 font-mono">Ratio: {post.aspectRatio}</span>}
                <span className="text-xs text-slate-400 flex items-center gap-1 font-mono">
                  <Eye className="w-3.5 h-3.5" /> {post.views} Views
                </span>
                <span className="font-bold text-xs text-slate-400 flex items-center gap-1 font-mono">
                  <Heart className="w-3.5 h-3.5 text-rose-500 fill-rose-500" /> {post.likes} Likes
                </span>
                
                {post.url && !(post.isEighteenPlus && !isAdmin) && !(isPremiereLocked && !isAdmin) && (
                  <button
                    id={`lightbox-download-${post.id}`}
                    onClick={handleDownloadClick}
                    className="flex items-center gap-1.5 px-3 py-1 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-semibold cursor-pointer transition-colors shadow-md"
                  >
                    <Download className="w-3.5 h-3.5" /> Download
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PROFESSIONAL THEATER-STYLE VIDEO LIGHTBOX MODAL */}
      <AnimatePresence>
        {showVideoPopup && (
          <div className="fixed inset-0 z-50 flex flex-col items-center justify-center p-4 bg-slate-950/95 backdrop-blur-md">
            {/* Immersive backdrop click to close */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={closeVideoPopup}
              className="absolute inset-0 cursor-pointer"
            />

            {/* Quick Action Close Button */}
            <button
              onClick={closeVideoPopup}
              className="absolute top-4 right-4 p-3 rounded-full bg-slate-900/80 border border-slate-800 text-slate-400 hover:text-slate-100 hover:scale-105 active:scale-95 transition-all z-20 cursor-pointer"
              title="Close Theater Mode"
            >
              ✕
            </button>

            {/* Main Cinema Screen Container */}
            <motion.div
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              transition={{ type: "spring", damping: 25, stiffness: 180 }}
              className={`relative z-10 w-full flex flex-col items-center justify-center transition-all duration-300 ${
                videoAspectRatio === "9:16" ? "max-w-xs sm:max-w-sm" : "max-w-4xl"
              }`}
            >
              {/* Cinema Ambient Glow Backlight (Ambient Mode) */}
              <div className="absolute -inset-8 sm:-inset-12 bg-gradient-to-r from-blue-600/25 via-indigo-600/35 to-purple-600/25 rounded-3xl blur-3xl opacity-90 pointer-events-none animate-pulse duration-[6000ms] z-0" />

              {/* Video Player Display Screen */}
              <div
                className={`w-full overflow-hidden bg-black rounded-2xl shadow-2xl border border-slate-800/80 relative transition-all duration-300 z-10 ${
                  videoAspectRatio === "9:16" ? "aspect-[9/16] max-h-[70vh]" : "aspect-video"
                }`}
              >
                 {localVideoUrl ? (
                   <div className="w-full h-full relative flex items-center justify-center bg-black group/local-player">
                     <video
                       key="popup-local-video"
                       ref={popupVideoRef}
                       src={localVideoUrl}
                       controls
                       playsInline
                       className="w-full h-full object-contain cursor-pointer"
                       onPlay={() => setPopupVideoPlaying(true)}
                       onPlaying={() => setPopupVideoPlaying(true)}
                       onPause={() => setPopupVideoPlaying(false)}
                       onEnded={() => setPopupVideoPlaying(false)}
                     />
                     {!popupVideoPlaying && (
                       <button
                         type="button"
                         onClick={togglePopupPlay}
                         className="absolute inset-0 w-full h-full flex items-center justify-center bg-black/45 hover:bg-black/50 transition-colors cursor-pointer z-20 group/overlay-play border-none"
                       >
                         <div className="w-16 h-16 rounded-full flex items-center justify-center bg-indigo-600/95 group-hover/overlay-play:bg-indigo-500 text-white shadow-2xl transition-all duration-300 scale-95 group-hover/overlay-play:scale-100">
                           <Play className="w-8 h-8 fill-current ml-1" />
                         </div>
                       </button>
                     )}
                    {localVideoName && (
                      <div className="absolute top-3 left-3 bg-slate-900/80 backdrop-blur-md px-3 py-1 rounded-lg text-[10px] text-slate-300 font-mono max-w-xs truncate border border-slate-800 pointer-events-none z-10">
                        📁 Selected File: {localVideoName}
                      </div>
                    )}
                  </div>
                ) : ytId ? (
                  <iframe
                    src={`https://www.youtube.com/embed/${ytId}?autoplay=1&mute=0&rel=0`}
                    title={post.title}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    allowFullScreen
                    className="w-full h-full border-none"
                  />
                ) : driveId ? (
                  <div className="w-full h-full relative overflow-hidden bg-black">
                    <iframe
                      src={`https://drive.google.com/file/d/${driveId}/preview`}
                      title={post.title}
                      allow="autoplay; fullscreen"
                      allowFullScreen
                      className="absolute left-0 w-full border-none"
                      style={{
                        top: "-45px", // Crop Google's default top black header bar
                        height: "calc(100% + 45px)",
                      }}
                    />
                  </div>
                ) : vimeoId ? (
                  <iframe
                    src={`https://player.vimeo.com/video/${vimeoId}?autoplay=1&muted=0`}
                    title={post.title}
                    allow="autoplay; fullscreen; picture-in-picture"
                    allowFullScreen
                    className="w-full h-full border-none"
                  />
                ) : (
                  <div className="w-full h-full relative flex items-center justify-center bg-black group/remote-player">
                    <video
                      key="popup-remote-video"
                      ref={popupVideoRef}
                      src={post.embedUrl || post.url}
                      controls
                      playsInline
                      onError={() => setVideoLoadError(true)}
                      className="w-full h-full object-contain cursor-pointer"
                      onPlay={() => setPopupVideoPlaying(true)}
                      onPlaying={() => setPopupVideoPlaying(true)}
                      onPause={() => setPopupVideoPlaying(false)}
                      onEnded={() => setPopupVideoPlaying(false)}
                    />
                    {!popupVideoPlaying && !videoLoadError && (
                      <button
                        type="button"
                        onClick={togglePopupPlay}
                        className="absolute inset-0 w-full h-full flex items-center justify-center bg-black/45 hover:bg-black/50 transition-colors cursor-pointer z-20 group/overlay-play border-none"
                      >
                        <div className="w-16 h-16 rounded-full flex items-center justify-center bg-indigo-600/95 group-hover/overlay-play:bg-indigo-500 text-white shadow-2xl transition-all duration-300 scale-95 group-hover/overlay-play:scale-100">
                          <Play className="w-8 h-8 fill-current ml-1" />
                        </div>
                      </button>
                    )}
                  </div>
                )}

                {/* Professional Resilience Error Feedback Overlay */}
                {videoLoadError && !localVideoUrl && (
                  <div className="absolute inset-0 bg-slate-950/98 flex flex-col items-center justify-center p-6 text-center z-10 overflow-y-auto">
                    <AlertCircle className="w-10 h-10 text-rose-500 mb-2 animate-pulse shrink-0" />
                    <p className="text-sm font-bold text-white mb-1">Playback Stopped or Blocked inside frame</p>
                    
                    {/* Bilingual English & Urdu Explanation */}
                    <div className="max-w-md bg-slate-900/60 p-3 rounded-xl border border-slate-800 text-left space-y-2 mb-4 shrink-0 text-[11px] leading-relaxed">
                      <p className="text-slate-300">
                        <strong className="text-amber-400">Note:</strong> Google Drive and certain hosts block playing inside editor iframe previews for security.
                      </p>
                      <p className="text-slate-300 text-right font-sans" dir="rtl">
                        <strong className="text-amber-400">اہم نوٹ:</strong> سیکیورٹی کی وجہ سے گوگل ڈرائیو یا کچھ سرورز اس ایڈیٹر ونڈو کے اندر پلے بیک بلاک کر دیتے ہیں۔
                      </p>
                      <p className="text-indigo-400 font-bold border-t border-slate-800/80 pt-1">
                        👉 Solution / حل:
                      </p>
                      <ul className="list-disc pl-4 text-slate-300 space-y-1">
                        <li>Click <strong>Direct Link</strong> below to view or download the video directly. (ڈاؤنلوڈ کرنے کے لیے لنک دبائیں)</li>
                        <li>Download the video to your device, then click <strong>Play Downloaded File</strong> to select and play it instantly offline! (ڈاؤنلوڈ شدہ فائل منتخب کر کے چلائیں)</li>
                      </ul>
                    </div>

                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <button
                        onClick={() => {
                          playSound("click");
                          window.open(`${window.location.origin}?standalone-player=1&postId=${post.id}`, '_blank');
                        }}
                        className="px-3 py-1.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-lg text-xs font-black cursor-pointer transition-all shadow-md flex items-center gap-1.5 animate-pulse border-none"
                        title="Open in standalone window to bypass all frame restrictions"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        🚀 Naye Tab Mein Chalaen (100% Guaranteed)
                      </button>


                      
                      <button
                        onClick={() => {
                          playSound("click");
                          fileInputRef.current?.click();
                        }}
                        className="px-3 py-1.5 bg-amber-600 hover:bg-amber-500 text-white rounded-lg text-xs font-bold cursor-pointer transition-colors shadow-md"
                      >
                        📁 Play Downloaded File
                      </button>

                      {post.url && !(post.isEighteenPlus && !isAdmin) && !(isPremiereLocked && !isAdmin) && (
                        <a
                          href={post.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-bold flex items-center gap-1 hover:no-underline transition-all shadow-md"
                        >
                          <Download className="w-3 h-3" />
                          Open Direct Link
                        </a>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Video Detail Info Footer Card */}
              <div className="w-full mt-4 text-center px-4 max-w-xl">
                <h4 className="font-display font-extrabold text-white text-base sm:text-lg tracking-tight leading-snug">
                  {post.title}
                </h4>
                <div className="flex items-center justify-center flex-wrap gap-2.5 mt-2.5 text-xs text-slate-400 font-mono">
                  <span className="bg-slate-900 border border-slate-800 px-2 py-0.5 rounded-md">
                    Format: {videoAspectRatio}
                  </span>
                  <span className="flex items-center gap-1">
                    <Eye className="w-3.5 h-3.5" /> {post.views} Views
                  </span>
                  <span className="flex items-center gap-1">
                    <Heart className="w-3.5 h-3.5 text-rose-500 fill-rose-500" /> {post.likes} Likes
                  </span>

                  {post.url && !(post.isEighteenPlus && !isAdmin) && !(isPremiereLocked && !isAdmin) && (
                    <button
                      onClick={handleDownloadClick}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-bold cursor-pointer transition-colors shadow-md border-none"
                    >
                      <Download className="w-3.5 h-3.5" /> Download Media
                    </button>
                  )}
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* BEAUTIFUL ADMIN POST ANALYTICS DASHBOARD MODAL */}
      <AnimatePresence>
        {showAdminDashboard && isAdmin && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm">
            {/* Backdrop overlay click dismiss */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowAdminDashboard(false)}
              className="absolute inset-0 cursor-pointer"
            />

            {/* Modal Body Container */}
            <motion.div
              initial={{ scale: 0.92, opacity: 0, y: 15 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.92, opacity: 0, y: 15 }}
              transition={{ type: "spring", duration: 0.5 }}
              className="relative bg-white dark:bg-slate-950 border border-slate-150 dark:border-slate-850 shadow-2xl rounded-3xl overflow-hidden flex flex-col max-h-[90vh] w-full max-w-lg z-10"
            >
              {/* Header */}
              <div className="p-5 border-b border-slate-100 dark:border-slate-850 flex items-center justify-between bg-slate-50/50 dark:bg-slate-900/20">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-amber-500/10 flex items-center justify-center text-amber-500">
                    <BarChart3 className="w-4.5 h-4.5" />
                  </div>
                  <div>
                    <h3 className="font-display font-black text-sm text-slate-900 dark:text-slate-100 uppercase tracking-tight flex items-center gap-1.5">
                      Admin Dashboard
                    </h3>
                    <p className="text-[10px] text-slate-400 dark:text-slate-500 font-medium font-sans">
                      Performance Metrics & Curation
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAdminDashboard(false)}
                  className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer font-bold text-sm"
                >
                  ✕
                </button>
              </div>

              {/* Scrollable Content Body */}
              <div className="flex-1 overflow-y-auto p-5 space-y-5">
                {/* Post Overview */}
                <div className="bg-slate-50 dark:bg-slate-900/40 p-3.5 rounded-2xl border border-slate-100 dark:border-slate-850/60">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[9px] font-bold text-indigo-500 uppercase tracking-wider">{post.category} Post</span>
                    <span className="text-[9px] text-slate-400 dark:text-slate-500 font-mono">ID: {post.id}</span>
                  </div>
                  <h4 className="font-display font-black text-xs text-slate-800 dark:text-slate-200 line-clamp-2 leading-snug">
                    {post.title}
                  </h4>
                </div>

                {/* Visibility Action Toggle inside Modal */}
                <div className="bg-slate-50 dark:bg-slate-900/40 p-3.5 rounded-2xl border border-slate-100 dark:border-slate-850/60 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-bold text-slate-700 dark:text-slate-300 block uppercase tracking-wide font-sans">Post Visibility</span>
                    <span className="text-[9px] text-slate-400 dark:text-slate-500 font-medium">
                      {post.isHidden ? "Currently hidden from feed" : "Publicly visible on feed"}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleToggleHide}
                    className={`px-3 py-1.5 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-all shadow-xs cursor-pointer border border-solid ${
                      post.isHidden
                        ? "bg-rose-500 hover:bg-rose-600 text-white border-rose-600"
                        : "bg-indigo-600 hover:bg-indigo-500 text-white border-indigo-700"
                    }`}
                  >
                    {post.isHidden ? (
                      <>
                        <Eye className="w-3.5 h-3.5" />
                        Unhide / Show Post
                      </>
                    ) : (
                      <>
                        <EyeOff className="w-3.5 h-3.5" />
                        Hide / Chupayein
                      </>
                    )}
                  </button>
                </div>

                {/* Modern Bento Grid Analytics Cards */}
                <div className="grid grid-cols-3 gap-3">
                  {/* Views Card */}
                  <div className="bg-blue-500/5 dark:bg-blue-500/10 border border-blue-500/10 dark:border-blue-500/25 p-3 rounded-2xl text-center flex flex-col items-center justify-center">
                    <div className="w-7 h-7 rounded-lg bg-blue-500/15 flex items-center justify-center mb-1.5 text-blue-500">
                      <Eye className="w-4 h-4" />
                    </div>
                    <span className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider block">Views</span>
                    <span className="text-base font-mono font-black text-slate-800 dark:text-slate-100 mt-0.5">
                      {post.views.toLocaleString()}
                    </span>
                  </div>

                  {/* Likes Card */}
                  <div className="bg-rose-500/5 dark:bg-rose-500/10 border border-rose-500/10 dark:border-rose-500/25 p-3 rounded-2xl text-center flex flex-col items-center justify-center">
                    <div className="w-7 h-7 rounded-lg bg-rose-500/15 flex items-center justify-center mb-1.5 text-rose-500">
                      <Heart className="w-4 h-4 fill-rose-500 text-rose-500" />
                    </div>
                    <span className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider block">Likes</span>
                    <span className="text-base font-mono font-black text-slate-800 dark:text-slate-100 mt-0.5">
                      {post.likes.toLocaleString()}
                    </span>
                  </div>

                  {/* Shares Card */}
                  <div className="bg-emerald-500/5 dark:bg-emerald-500/10 border border-emerald-500/10 dark:border-emerald-500/25 p-3 rounded-2xl text-center flex flex-col items-center justify-center">
                    <div className="w-7 h-7 rounded-lg bg-emerald-500/15 flex items-center justify-center mb-1.5 text-emerald-500">
                      <Share2 className="w-4 h-4" />
                    </div>
                    <span className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider block">Shares</span>
                    <span className="text-base font-mono font-black text-slate-800 dark:text-slate-100 mt-0.5">
                      {(post.shares || 0).toLocaleString()}
                    </span>
                  </div>
                </div>

                {/* Comments Curation List */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-850 pb-2">
                    <h5 className="font-display font-extrabold text-xs text-slate-700 dark:text-slate-300 uppercase tracking-wide flex items-center gap-1.5">
                      <MessageSquare className="w-4 h-4 text-indigo-500" />
                      Curation Inbox ({post.comments?.length || 0})
                    </h5>
                    <span className="text-[9px] text-slate-400 dark:text-slate-500 font-semibold uppercase">Delete Any Comment</span>
                  </div>

                  <div className="space-y-2.5 max-h-[220px] overflow-y-auto pr-1">
                    {post.comments && post.comments.length > 0 ? (
                      post.comments.map((comment, i) => {
                        const isVoiceComment = comment.startsWith("[VOICE]:");
                        const voiceUrl = isVoiceComment ? comment.substring(8) : "";

                        return (
                          <div
                            key={i}
                            className="bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 text-xs px-3.5 py-3 rounded-xl border border-slate-100 dark:border-slate-850 flex items-start justify-between gap-3 shadow-xs"
                          >
                            <div className="flex-1 min-w-0">
                              {isVoiceComment ? (
                                <div className="flex flex-col space-y-1.5">
                                  <span className="text-[9px] font-bold text-indigo-500 uppercase tracking-wide flex items-center gap-1">
                                    <Mic className="w-2.5 h-2.5 text-indigo-500 animate-pulse" /> Voice Comment
                                  </span>
                                  <audio src={voiceUrl} controls className="w-full h-8 rounded mt-1" />
                                </div>
                              ) : (
                                comment
                              )}
                            </div>
                            {onDeleteComment && (
                              <button
                                type="button"
                                onClick={() => onDeleteComment(post.id, comment)}
                                className="text-slate-400 hover:text-rose-500 dark:hover:text-rose-400 p-1.5 rounded-md hover:bg-rose-50 dark:hover:bg-rose-950/20 transition-all cursor-pointer self-center shrink-0"
                                title="Delete comment"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        );
                      })
                    ) : (
                      <div className="flex flex-col items-center justify-center py-8 text-center text-slate-400 dark:text-slate-500 space-y-1.5">
                        <MessageSquare className="w-8 h-8 text-slate-300 dark:text-slate-700" />
                        <p className="text-xs">No comments yet on this post.</p>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Bottom Footer Actions */}
              <div className="p-4 bg-slate-50 dark:bg-slate-900/50 border-t border-slate-100 dark:border-slate-850 text-center">
                <button
                  type="button"
                  onClick={() => setShowAdminDashboard(false)}
                  className="w-full py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs rounded-xl shadow-md transition-all cursor-pointer"
                >
                  Close Dashboard
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
