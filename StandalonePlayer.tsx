import React, { useState, useEffect, useRef } from "react";
import { 
  Play, Pause, Heart, Eye, Download, MessageSquare, Send, Film, Share2, 
  Check, ExternalLink, RefreshCw, ArrowLeft, Loader2, AlertCircle, FolderOpen 
} from "lucide-react";
import { Post, AdminSettings } from "../types";
import { db } from "../firebase";
import { doc, onSnapshot, updateDoc, increment, arrayUnion, arrayRemove } from "firebase/firestore";
import { playSound } from "../utils/sound";
import VerifiedTick from "./VerifiedTick";

interface StandalonePlayerProps {
  postId: string;
  onClose: () => void;
  adminSettings: AdminSettings;
  isAdmin: boolean;
}

export default function StandalonePlayer({ postId, onClose, adminSettings, isAdmin }: StandalonePlayerProps) {
  const [post, setPost] = useState<Post | null>(null);
  const [loading, setLoading] = useState(true);
  const [videoIsLoading, setVideoIsLoading] = useState(true);
  const [videoLoadError, setVideoLoadError] = useState(false);
  const [useClassicEmbed, setUseClassicEmbed] = useState(false);
  const [videoAspectRatio, setVideoAspectRatio] = useState<"16:9" | "9:16">("16:9");
  const [drivePlayMode, setDrivePlayMode] = useState<"stream" | "iframe">("stream");
  
  // Local device file stream fallback
  const [localVideoUrl, setLocalVideoUrl] = useState<string | null>(null);
  const [localVideoName, setLocalVideoName] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Custom play/pause control overlay states
  const [popupVideoPlaying, setPopupVideoPlaying] = useState(false);
  const popupVideoRef = useRef<HTMLVideoElement>(null);

  const togglePopupPlay = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (popupVideoRef.current) {
      if (popupVideoRef.current.paused) {
        popupVideoRef.current.play()
          .then(() => setPopupVideoPlaying(true))
          .catch((err) => {
            console.warn("Standalone player play blocked, trying muted play:", err);
            if (popupVideoRef.current) {
              popupVideoRef.current.muted = true;
              popupVideoRef.current.play()
                .then(() => setPopupVideoPlaying(true))
                .catch((e2) => console.error("Muted play also blocked:", e2));
            }
          });
      } else {
        popupVideoRef.current.pause();
        setPopupVideoPlaying(false);
      }
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      if (popupVideoRef.current) {
        popupVideoRef.current.play()
          .then(() => setPopupVideoPlaying(true))
          .catch((err) => {
            console.warn("Standalone player autoplay blocked:", err);
            setPopupVideoPlaying(false);
          });
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [postId, localVideoUrl]);

  // Likes and interactions tracking
  const [isLiked, setIsLiked] = useState<boolean>(() => {
    try {
      const liked = localStorage.getItem("farhan_liked_posts");
      if (liked) {
        const likedArray = JSON.parse(liked);
        return likedArray.includes(postId);
      }
    } catch (e) {}
    return false;
  });

  // Comments/Feedback states
  const [newComment, setNewComment] = useState("");
  const [copied, setCopied] = useState(false);

  // Subscribe to real-time changes of the specific post in Firestore
  useEffect(() => {
    setLoading(true);
    const unsubscribe = onSnapshot(
      doc(db, "posts", postId),
      (docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data();
          const p: Post = {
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
          };
          setPost(p);
          
          // Initial aspect ratio setup
          if (data.aspectRatio === "9:16") {
            setVideoAspectRatio("9:16");
          } else {
            setVideoAspectRatio("16:9");
          }

          // Trigger view count once
          updateDoc(doc(db, "posts", postId), {
            views: increment(1)
          }).catch(console.error);

        } else {
          setPost(null);
        }
        setLoading(false);
      },
      (error) => {
        console.error("Error loading standalone post:", error);
        setLoading(false);
      }
    );

    return unsubscribe;
  }, [postId]);

  // Cleanup local URLs on unmount
  useEffect(() => {
    return () => {
      if (localVideoUrl) {
        URL.revokeObjectURL(localVideoUrl);
      }
    };
  }, [localVideoUrl]);

  if (loading) {
    return (
      <div className="fixed inset-0 bg-slate-950 flex flex-col items-center justify-center text-white p-6 z-50">
        <Loader2 className="w-12 h-12 text-indigo-500 animate-spin mb-4" />
        <p className="text-sm font-bold uppercase tracking-wider text-slate-400">Opening Standalone Cinema Player...</p>
      </div>
    );
  }

  if (!post) {
    return (
      <div className="fixed inset-0 bg-slate-950 flex flex-col items-center justify-center text-white p-6 text-center z-50">
        <AlertCircle className="w-14 h-14 text-rose-500 mb-4 animate-pulse" />
        <h2 className="text-xl font-bold font-display mb-2">Publication Not Found</h2>
        <p className="text-slate-400 text-sm max-w-sm mb-6">The post might have been deleted by the administrator, or the ID is invalid.</p>
        <button
          onClick={onClose}
          className="px-5 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-sm font-bold cursor-pointer transition-colors"
        >
          Back to feed
        </button>
      </div>
    );
  }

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

  const handleLike = async () => {
    playSound("click");
    const newLikedState = !isLiked;
    setIsLiked(newLikedState);

    // Save locally
    try {
      const liked = localStorage.getItem("farhan_liked_posts");
      let likedArray = liked ? JSON.parse(liked) : [];
      if (newLikedState) {
        if (!likedArray.includes(postId)) likedArray.push(postId);
      } else {
        likedArray = likedArray.filter((id: string) => id !== postId);
      }
      localStorage.setItem("farhan_liked_posts", JSON.stringify(likedArray));
    } catch (e) {}

    // Update in Firestore
    try {
      await updateDoc(doc(db, "posts", postId), {
        likes: increment(newLikedState ? 1 : -1)
      });
    } catch (e) {
      console.error(e);
    }
  };

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim()) return;

    playSound("success");
    const commentBody = `Admin: ${newComment.trim()}`;
    setNewComment("");

    try {
      await updateDoc(doc(db, "posts", postId), {
        comments: arrayUnion(commentBody)
      });
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteComment = async (commentText: string) => {
    playSound("click");
    try {
      await updateDoc(doc(db, "posts", postId), {
        comments: arrayRemove(commentText)
      });
    } catch (err) {
      console.error(err);
    }
  };

  const handleShare = () => {
    playSound("click");
    const shareUrl = `${window.location.origin}?standalone-player=1&postId=${postId}`;
    navigator.clipboard.writeText(shareUrl).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
    
    // Increment share counter in DB
    updateDoc(doc(db, "posts", postId), {
      shares: increment(1)
    }).catch(console.error);
  };

  // Resolve Drive ID
  const driveIdMatch = post.url?.match(/\/file\/d\/([a-zA-Z0-9_-]{25,110})/) || post.embedUrl?.match(/\/file\/d\/([a-zA-Z0-9_-]{25,110})/);
  const driveId = driveIdMatch ? driveIdMatch[1] : null;

  const ytIdMatch = post.url?.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|\&v=|\/shorts\/))([a-zA-Z0-9_-]{11})/);
  const ytId = ytIdMatch ? ytIdMatch[1] : null;

  const vimeoIdMatch = post.url?.match(/(?:vimeo\.com\/|player\.vimeo\.com\/video\/)(\d+)/);
  const vimeoId = vimeoIdMatch ? vimeoIdMatch[1] : null;

  return (
    <div className="fixed inset-0 bg-slate-950 text-slate-100 flex flex-col lg:flex-row z-50 overflow-hidden font-sans">
      
      {/* LEFT HAND SIDE: CINEMA BIG MONITOR SCREEN */}
      <div className="flex-1 flex flex-col bg-black relative justify-center items-center p-4 lg:p-8">
        
        {/* Top Control Bar */}
        <div className="absolute top-4 left-4 right-4 flex items-center justify-between z-20">
          <button
            onClick={onClose}
            className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-slate-900/80 border border-slate-800 text-slate-200 hover:text-white transition-all hover:scale-103 cursor-pointer text-xs font-bold font-sans backdrop-blur-md"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Feed Main Wapis</span>
          </button>

          <div className="flex items-center gap-2">
            <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 rounded-full text-[10px] font-black uppercase font-mono tracking-widest animate-pulse">
              ● STANDALONE CINEMA ACTIVE
            </span>
            <span className="text-[10px] bg-slate-900 border border-slate-800 text-slate-400 font-mono px-2 py-0.5 rounded">
              {videoAspectRatio}
            </span>
          </div>
        </div>

        {/* Video Player Main Canvas */}
        <div 
          className={`relative w-full max-w-4xl mx-auto rounded-2xl overflow-hidden shadow-2xl shadow-indigo-950/20 border border-slate-900 bg-slate-950/40 ${
            videoAspectRatio === "9:16" ? "aspect-[9/16] max-h-[82vh]" : "aspect-video"
          }`}
        >
          {localVideoUrl ? (
            <div className="w-full h-full relative flex items-center justify-center bg-black">
              <video
                key="standalone-local-video"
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
                <div className="absolute top-3 left-3 bg-slate-900/90 backdrop-blur-md px-3 py-1.5 rounded-lg text-[10px] text-emerald-400 font-mono max-w-xs truncate border border-slate-800 pointer-events-none z-10">
                  📁 Active File: {localVideoName}
                </div>
              )}
            </div>
          ) : ytId ? (
            <iframe
              src={`https://www.youtube.com/embed/${ytId}?autoplay=1&mute=0&rel=0`}
              title={post.title}
              allow="autoplay; encrypted-media; gyroscope; picture-in-picture"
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
            <div className="w-full h-full relative flex items-center justify-center bg-black">
              <video
                key="standalone-remote-video"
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

          {/* Bilingual English & Urdu Overlay for Standalone Benefits */}
          {videoLoadError && !localVideoUrl && (
            <div className="absolute inset-0 bg-slate-950/98 flex flex-col items-center justify-center p-6 text-center z-10 overflow-y-auto">
              <AlertCircle className="w-12 h-12 text-rose-500 mb-2.5 animate-pulse" />
              <p className="text-sm font-extrabold text-white mb-1.5 uppercase tracking-wide">Stream Restriction detected</p>
              
              <div className="max-w-md bg-slate-900/60 p-4 rounded-xl border border-slate-800 text-left space-y-2.5 mb-5 text-[11px] leading-relaxed">
                <p className="text-slate-300">
                  Some hosts limit background playback within web previews. Don't worry, here is the guaranteed fix:
                </p>
                <p className="text-slate-300 text-right font-sans" dir="rtl">
                  گوگل ڈرائیو اور کچھ دوسرے سرورز براہ راست اسٹریم کو محدود کر دیتے ہیں۔ پریشان نہ ہوں، یہ طریقہ آزمائیں:
                </p>
                <div className="border-t border-slate-800/85 pt-1.5 flex flex-col gap-1.5">
                  <span className="text-amber-400 font-bold">1. Download Video (ڈاؤنلوڈ کریں)</span>
                  <p className="text-[10px] text-slate-400 pl-3">
                    Click the <strong>Direct Link / Save</strong> button below to save the video directly onto your phone/computer.
                  </p>
                  
                  <span className="text-amber-400 font-bold">2. Play Offline (آفلائن چلائیں)</span>
                  <p className="text-[10px] text-slate-400 pl-3">
                    Once downloaded, click <strong>Play Downloaded File</strong> here and select the file. It will play instantly in ultra high speed!
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  onClick={() => {
                    playSound("click");
                    fileInputRef.current?.click();
                  }}
                  className="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-500 text-white rounded-lg text-xs font-bold cursor-pointer transition-colors shadow-md"
                >
                  📁 Play Downloaded File
                </button>

                {post.url && (
                  <a
                    href={post.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-bold flex items-center gap-1 hover:no-underline transition-all shadow-md"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Open / Save Video
                  </a>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Bottom player helper tools */}
        <div className="w-full max-w-4xl mt-4 flex flex-wrap items-center justify-between gap-3 bg-slate-900/30 p-3 rounded-2xl border border-slate-850">
          <div className="flex items-center gap-2">
            

            <button
              onClick={() => {
                playSound("click");
                fileInputRef.current?.click();
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-600/90 hover:bg-amber-500 text-white rounded-xl text-xs font-bold cursor-pointer transition-all shadow-md"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span>{localVideoUrl ? "Change Local File" : "Play Local/Offline File"}</span>
            </button>

            {localVideoUrl && (
              <button
                onClick={() => {
                  playSound("click");
                  if (localVideoUrl) {
                    URL.revokeObjectURL(localVideoUrl);
                  }
                  setLocalVideoUrl(null);
                  setLocalVideoName(null);
                  setVideoLoadError(false);
                  setVideoIsLoading(true);
                }}
                className="p-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded-lg text-xs font-bold cursor-pointer transition-colors"
                title="Reset stream"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            )}

            <input
              type="file"
              ref={fileInputRef}
              onChange={handleLocalFileChange}
              accept="video/*"
              className="hidden"
            />
          </div>

          {post.url && (
            <a
              href={post.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 px-4 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold cursor-pointer transition-colors shadow-md hover:no-underline"
            >
              <Download className="w-4 h-4" /> Download/Direct Link
            </a>
          )}
        </div>

      </div>

      {/* RIGHT HAND SIDE: INTERACTIVE META-PANEL & FEEDBACK */}
      <div className="w-full lg:w-[420px] bg-slate-900 border-t lg:border-t-0 lg:border-l border-slate-850 flex flex-col h-[50vh] lg:h-full overflow-hidden">
        
        {/* Publication Header */}
        <div className="p-5 border-b border-slate-850">
          <div className="flex items-center gap-2.5 mb-3">
            <img
              src={adminSettings.adminPhotoUrl || "/src/assets/images/admin_profile_1782843481496.jpg"}
              alt="Admin Profile"
              className="w-10 h-10 rounded-full object-cover border border-indigo-500/30 shadow-sm"
              onError={(e) => {
                e.currentTarget.src = "/src/assets/images/admin_profile_1782843481496.jpg";
              }}
            />
            <div>
              <div className="flex items-center gap-1">
                <span className="font-bold text-sm tracking-tight text-white">{adminSettings.adminName || "adminhuryra"}</span>
                <VerifiedTick styleName={adminSettings.tickStyle} />
              </div>
              <p className="text-[10px] text-slate-400 font-medium font-sans">Official Publication</p>
            </div>
          </div>

          <h1 className="font-display font-extrabold text-white text-base sm:text-lg tracking-tight leading-snug mb-2">
            {post.title}
          </h1>

          {post.hashtags && post.hashtags.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mb-2.5">
              {post.hashtags.map((tag, idx) => (
                <span
                  key={idx}
                  className="px-2 py-0.5 rounded-md bg-slate-950 text-indigo-400 text-[10px] font-bold border border-slate-850"
                >
                  #{tag.replace(/^#/, "")}
                </span>
              ))}
            </div>
          )}

          {/* Real-time counters bar */}
          <div className="flex items-center gap-4 mt-3 text-xs text-slate-400 font-mono pt-3 border-t border-slate-850/60">
            <span className="flex items-center gap-1 bg-slate-950/40 px-2 py-1 rounded border border-slate-850">
              <Eye className="w-3.5 h-3.5 text-slate-500" /> {post.views} Views
            </span>
            <span className="flex items-center gap-1 bg-slate-950/40 px-2 py-1 rounded border border-slate-850">
              <Heart className="w-3.5 h-3.5 text-rose-500 fill-rose-500" /> {post.likes} Likes
            </span>
            <span className="flex items-center gap-1 bg-slate-950/40 px-2 py-1 rounded border border-slate-850">
              <Share2 className="w-3.5 h-3.5 text-indigo-400" /> {post.shares} Shares
            </span>
          </div>
        </div>

        {/* Comments Stream Panel */}
        <div className="flex-1 p-5 overflow-y-auto space-y-3.5 bg-slate-950/20">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <MessageSquare className="w-3.5 h-3.5" /> Comments & Reviews ({post.comments?.length || 0})
          </h3>

          {post.comments && post.comments.length > 0 ? (
            <div className="space-y-3 pt-1">
              {post.comments.map((comment, index) => {
                const isAdminComment = comment.startsWith("Admin:");
                const cleanText = comment.replace(/^Admin:\s*/i, "");
                
                return (
                  <div 
                    key={index} 
                    className={`p-3 rounded-2xl text-xs leading-relaxed border transition-all ${
                      isAdminComment 
                        ? "bg-indigo-950/25 border-indigo-900/30 text-indigo-100" 
                        : "bg-slate-900 border-slate-850 text-slate-200"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <div className="flex items-center gap-1">
                        <span className="font-extrabold text-[10px] tracking-wide text-white uppercase">
                          {isAdminComment ? "Admin Official" : "Anonymous User"}
                        </span>
                        {isAdminComment && <VerifiedTick styleName={adminSettings.tickStyle} />}
                      </div>
                      
                      {isAdmin && (
                        <button
                          onClick={() => handleDeleteComment(comment)}
                          className="text-[10px] text-rose-400 hover:text-rose-300 font-bold transition-all hover:scale-103 cursor-pointer border-none bg-transparent"
                        >
                          Delete
                        </button>
                      )}
                    </div>
                    <p className="break-words leading-relaxed font-sans">{cleanText}</p>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="py-8 text-center text-slate-500 font-medium">
              No comments posted yet. Write the first review!
            </div>
          )}
        </div>

        {/* Bottom Interactions Bar */}
        <div className="p-4 bg-slate-900/80 border-t border-slate-850 flex flex-col gap-3">
          
          <div className="flex items-center justify-between gap-3">
            {/* Like Toggle */}
            <button
              onClick={handleLike}
              className={`flex-1 py-2 rounded-xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer transition-all border ${
                isLiked 
                  ? "bg-rose-500/10 border-rose-500/30 text-rose-500 font-extrabold" 
                  : "bg-slate-950 border-slate-850 text-slate-300 hover:text-rose-400"
              }`}
            >
              <Heart className={`w-4 h-4 ${isLiked ? "fill-current" : ""}`} />
              <span>{isLiked ? "Liked!" : "Like Publication"}</span>
            </button>

            {/* Share link button */}
            <button
              onClick={handleShare}
              className="px-4 py-2 bg-slate-950 border border-slate-850 hover:text-white text-slate-300 rounded-xl text-xs font-bold cursor-pointer transition-colors relative flex items-center gap-1.5"
            >
              {copied ? <Check className="w-4 h-4 text-green-500" /> : <Share2 className="w-4 h-4" />}
              <span>{copied ? "Copied Link!" : "Share URL"}</span>
            </button>
          </div>

          {/* New comment input field */}
          <form onSubmit={handleCommentSubmit} className="flex gap-2">
            <input
              type="text"
              placeholder="Post a response comment..."
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
              className="flex-1 bg-slate-950 text-slate-100 rounded-xl px-3.5 py-2 text-xs border border-slate-850 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 transition-all placeholder:text-slate-500"
            />
            <button
              type="submit"
              className="p-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl transition-all cursor-pointer shadow-md"
              title="Send comment"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>

        </div>

      </div>

    </div>
  );
}
