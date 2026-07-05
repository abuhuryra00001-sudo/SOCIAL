import { Post } from "./types";

/**
 * Extracts the file ID from a Google Drive shareable link.
 */
export function getGoogleDriveId(url: string): string | null {
  if (!url) return null;

  // Match lh3.googleusercontent.com/d/{id} or similar
  const lhMatch = url.match(/lh3\.googleusercontent\.com\/d\/([a-zA-Z0-9_-]{25,110})/);
  if (lhMatch) return lhMatch[1];

  // Try matching /file/d/{id} or /d/{id} (standard formats)
  const fileDMatch = url.match(/\/file\/d\/([a-zA-Z0-9_-]{25,110})/);
  if (fileDMatch) return fileDMatch[1];
  
  const dMatch = url.match(/\/d\/([a-zA-Z0-9_-]{25,110})/);
  if (dMatch) return dMatch[1];
  
  // Try matching open?id={id} or uc?id={id} or open.id=
  const idParamMatch = url.match(/[?&]id=([a-zA-Z0-9_-]{25,110})/);
  if (idParamMatch) return idParamMatch[1];
  
  // Fallback regex matching general patterns
  const regExp = /(?:https?:\/\/)?(?:drive\.google\.com\/(?:file\/d\/|open\?id=|drive\/folders\/)|docs\.google\.com\/.*?\/d\/)([a-zA-Z0-9_-]{25,110})/;
  const match = url.match(regExp);
  return match ? match[1] : null;
}

/**
 * Extracts the video ID from a YouTube link.
 */
export function getYouTubeId(url: string): string | null {
  if (!url) return null;
  // Handle shorts format specifically
  const shortsMatch = url.match(/\/shorts\/([a-zA-Z0-9_-]{11})/);
  if (shortsMatch) return shortsMatch[1];

  const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|\&v=)([^#\&\?]*).*/;
  const match = url.match(regExp);
  if (match && match[2].length === 11) {
    return match[2];
  }
  
  // Alternative match for standard query parameter
  try {
    const urlObj = new URL(url);
    const v = urlObj.searchParams.get("v");
    if (v && v.length === 11) return v;
  } catch (e) {}

  return null;
}

/**
 * Extracts the video ID from a Vimeo link.
 */
export function getVimeoId(url: string): string | null {
  const regExp = /(?:https?:\/\/)?(?:www\.)?(?:vimeo\.com\/|player\.vimeo\.com\/video\/)(\d+)/;
  const match = url.match(regExp);
  return match ? match[1] : null;
}

/**
 * Resolves any raw user link into an embedUrl suitable for iframes, img tags, or video elements.
 */
export function resolvePostUrls(url: string, category: "video" | "image" | "voice"): { embedUrl: string; downloadUrl: string } {
  if (url.startsWith("data:audio/")) {
    return {
      embedUrl: url,
      downloadUrl: url
    };
  }

  const driveId = getGoogleDriveId(url);
  if (driveId) {
    if (category === "video") {
      return {
        embedUrl: `https://drive.google.com/file/d/${driveId}/preview`,
        downloadUrl: `https://drive.google.com/uc?export=download&id=${driveId}`
      };
    } else if (category === "voice") {
      return {
        embedUrl: `https://drive.google.com/uc?export=download&id=${driveId}`,
        downloadUrl: `https://drive.google.com/uc?export=download&id=${driveId}`
      };
    } else {
      return {
        // lh3.googleusercontent.com/d/{id} is standard, super fast direct image viewer
        embedUrl: `https://lh3.googleusercontent.com/d/${driveId}`,
        downloadUrl: `https://drive.google.com/uc?export=download&id=${driveId}`
      };
    }
  }

  const ytId = getYouTubeId(url);
  if (ytId && category === "video") {
    return {
      embedUrl: `https://www.youtube.com/embed/${ytId}`,
      downloadUrl: url // YouTube cannot be directly downloaded simply, return original URL
    };
  }

  const vimeoId = getVimeoId(url);
  if (vimeoId && category === "video") {
    return {
      embedUrl: `https://player.vimeo.com/video/${vimeoId}`,
      downloadUrl: url
    };
  }

  // Fallback for regular web links
  return {
    embedUrl: url,
    downloadUrl: url
  };
}

/**
 * Dynamically detects the aspect ratio of an image by loading it in memory.
 */
export function detectImageAspectRatio(url: string, category: "video" | "image" | "voice"): Promise<"16:9" | "9:16"> {
  return new Promise((resolve) => {
    if (category === "voice") {
      resolve("16:9");
      return;
    }

    const lowerUrl = url.toLowerCase();
    const hasPortraitHint = 
      lowerUrl.includes("portrait") || 
      lowerUrl.includes("vertical") || 
      lowerUrl.includes("shorts") || 
      lowerUrl.includes("reels") || 
      lowerUrl.includes("tiktok") ||
      lowerUrl.includes("9-16") ||
      lowerUrl.includes("9_16");

    const timeoutId = setTimeout(() => {
      resolve(hasPortraitHint ? "9:16" : "16:9");
    }, 2500);

    const safeResolve = (val: "16:9" | "9:16") => {
      clearTimeout(timeoutId);
      resolve(val);
    };

    // If it's a video and a YouTube link, check if it's a Short
    const ytId = getYouTubeId(url);
    if (ytId && category === "video") {
      if (url.includes("/shorts/") || hasPortraitHint) {
        safeResolve("9:16");
      } else {
        safeResolve("16:9");
      }
      return;
    }

    // Vimeo videos
    const vimeoId = getVimeoId(url);
    if (vimeoId && category === "video") {
      if (hasPortraitHint) {
        safeResolve("9:16");
      } else {
        safeResolve("16:9");
      }
      return;
    }

    // Resolve Google Drive images/videos to direct link for loading
    let testUrl = url;
    const driveId = getGoogleDriveId(url);
    if (driveId) {
      if (category === "video") {
        testUrl = `https://drive.google.com/uc?export=download&id=${driveId}`;
      } else {
        testUrl = `https://lh3.googleusercontent.com/d/${driveId}`;
      }
    }

    if (category === "image") {
      const img = new Image();
      img.onload = () => {
        const ratio = img.naturalWidth / img.naturalHeight;
        if (ratio >= 1) {
          safeResolve("16:9");
        } else {
          safeResolve("9:16");
        }
      };
      img.onerror = () => {
        safeResolve(hasPortraitHint ? "9:16" : "16:9");
      };
      img.src = testUrl;
    } else if (category === "video") {
      const video = document.createElement("video");
      video.preload = "metadata";
      video.onloadedmetadata = () => {
        const ratio = video.videoWidth / video.videoHeight;
        if (ratio >= 1) {
          safeResolve("16:9");
        } else {
          safeResolve("9:16");
        }
      };
      video.onerror = () => {
        safeResolve(hasPortraitHint ? "9:16" : "16:9");
      };
      video.src = testUrl;
    } else {
      safeResolve(hasPortraitHint ? "9:16" : "16:9");
    }
  });
}

/**
 * Triggers a native file download in the browser.
 */
export function triggerDownload(url: string, filename: string) {
  const driveId = getGoogleDriveId(url);
  let downloadUrl = url;
  if (driveId) {
    downloadUrl = `https://drive.google.com/uc?export=download&id=${driveId}`;
  }

  // Create an anchor and trigger click
  const a = document.createElement("a");
  a.href = downloadUrl;
  a.target = "_blank";
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
