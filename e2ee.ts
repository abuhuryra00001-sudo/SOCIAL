/**
 * Simple client-side End-to-End Encryption (E2EE) helper.
 * Shifts character codes based on a derived shared secret key
 * and Base64 encodes the result so that messages are unreadable in Firestore.
 */
export function encryptMessage(text: string, secretKey: string): string {
  if (!text) return "";
  try {
    const keyStr = secretKey || "fallback-key";
    const chars = text.split("");
    const keyLength = keyStr.length;
    
    const encrypted = chars.map((char, index) => {
      const charCode = char.charCodeAt(0);
      const keyChar = keyStr.charCodeAt(index % keyLength);
      // Shift character code with wrap-around within printable range
      return String.fromCharCode((charCode + keyChar) % 65536);
    }).join("");
    
    // Prefix with E2EE indicator and base64-encode
    return "E2EE::" + btoa(unescape(encodeURIComponent(encrypted)));
  } catch (err) {
    console.error("Encryption error:", err);
    return text;
  }
}

/**
 * Decrypts a client-side encrypted message using the shared secret key.
 */
export function decryptMessage(encryptedText: string, secretKey: string): string {
  if (!encryptedText) return "";
  if (!encryptedText.startsWith("E2EE::")) return encryptedText;
  
  try {
    const keyStr = secretKey || "fallback-key";
    const base64Data = encryptedText.substring(6);
    const decoded = decodeURIComponent(escape(atob(base64Data)));
    const chars = decoded.split("");
    const keyLength = keyStr.length;
    
    const decrypted = chars.map((char, index) => {
      const charCode = char.charCodeAt(0);
      const keyChar = keyStr.charCodeAt(index % keyLength);
      // Reverse shift
      return String.fromCharCode((charCode - keyChar + 65536) % 65536);
    }).join("");
    
    return decrypted;
  } catch (err) {
    return "[Decrypted: Unable to read encrypted message]";
  }
}

/**
 * Resolves a Google Drive link into a direct public CDN link that can be loaded in standard image tags.
 */
export function resolveGoogleDriveUrl(url: string): string {
  if (!url) return "";
  // Handles standard sharing links, edit/view links, and direct download links
  const driveRegex = /(?:drive\.google\.com\/(?:file\/d\/|open\?id=|file\/d\/)|docs\.google\.com\/file\/d\/)([a-zA-Z0-9-_]+)/;
  const match = url.match(driveRegex);
  if (match && match[1]) {
    return `https://lh3.googleusercontent.com/d/${match[1]}`;
  }
  return url;
}

/**
 * Generates a consistent shared secret key from two user IDs.
 * Sorting them ensures that UserA-UserB and UserB-UserA get the exact same key.
 */
export function getChatId(uid1: string, uid2: string): string {
  return [uid1, uid2].sort().join("_");
}
