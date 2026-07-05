export interface Post {
  id: string;
  title: string;
  url?: string;
  embedUrl?: string; // Resolved URL for previewing/embedding
  aspectRatio?: "16:9" | "9:16";
  category: "video" | "image" | "text" | "voice";
  views: number;
  likes: number;
  comments: string[]; // Simple raw list of text strings
  createdAt: number;
  hashtags?: string[]; // Optional hashtags
  shares?: number; // Optional shares count
  isEighteenPlus?: boolean; // 18+ Section restricted post
  isHidden?: boolean; // Admin can hide/unhide posts
  premiereTime?: number; // Target timestamp for premiere release
}

export interface SlideItem {
  id: string;
  url: string;
  title: string;
}

export interface AdminSettings {
  adminName: string;
  adminPhotoUrl: string;
  tickStyle: string;
  appName?: string;
  appFont?: string;
  appStyle?: string;
  appLogo?: string;
  appLogoUrl?: string;
  blockedUntil?: { [featureId: string]: number };
}

export interface UserProfile {
  uid: string;
  email: string;
  username: string;
  name: string;
  photoUrl: string;
  online: boolean;
  lastSeen: number;
  createdAt: number;
  isBanned?: boolean;
  bannedAt?: number;
  banDuration?: number; // Custom ban duration in ms (default to 1 day)
}

export interface UnbanRequest {
  id: string;
  email: string;
  message: string;
  username?: string;
  createdAt: number;
  status: "pending" | "resolved";
}

export interface ChatMessage {
  id: string;
  chatId: string; // admin_userId OR minUid_maxUid
  senderId: string;
  senderName: string;
  senderPhoto?: string;
  text: string;
  createdAt: number;
  isEncrypted: boolean;
  recipientId: string; // 'admin' or other userId
}
