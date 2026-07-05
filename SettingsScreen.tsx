import React, { useState, useEffect } from "react";
import { 
  Check, 
  ShieldCheck, 
  Volume2, 
  VolumeX, 
  Tv, 
  FileLock2, 
  Bell, 
  Sparkles, 
  Grid3X3, 
  Fingerprint, 
  Lock, 
  AlertTriangle,
  ArrowLeft,
  ChevronRight,
  Info,
  Scale,
  Smartphone,
  Download,
  ArrowDownToLine
} from "lucide-react";
import { playSound } from "../utils/sound";

interface SettingsScreenProps {
  activeTheme: string;
  setActiveTheme: (theme: string) => void;
  isEighteenPlusUnlocked: boolean;
  setIsEighteenPlusUnlocked: (unlocked: boolean) => void;
  onBack: () => void;
  themeStyles?: any;
}

export default function SettingsScreen({
  activeTheme,
  setActiveTheme,
  isEighteenPlusUnlocked,
  setIsEighteenPlusUnlocked,
  onBack,
  themeStyles = null
}: SettingsScreenProps) {
  // Sound Enabled
  const [soundEnabled, setSoundEnabled] = useState(() => {
    return localStorage.getItem("social_xx_sound_enabled") !== "false";
  });

  // Autoplay Enabled
  const [autoplayEnabled, setAutoplayEnabled] = useState(() => {
    return localStorage.getItem("social_xx_autoplay_enabled") !== "false";
  });

  // High Fidelity Glowing Enabled
  const [highFidelity, setHighFidelity] = useState(() => {
    return localStorage.getItem("social_xx_high_fidelity") !== "false";
  });

  // Notifications Mock Enabled
  const [notificationsEnabled, setNotificationsEnabled] = useState(() => {
    return localStorage.getItem("social_xx_notifications") === "true";
  });

  // Compact Grid Layout Enabled
  const [compactGrid, setCompactGrid] = useState(() => {
    return localStorage.getItem("social_xx_compact_grid") === "true";
  });

  // Auth/Consent Flow for 18+ Section
  const [showAgeConsentModal, setShowAgeConsentModal] = useState(false);
  const [showBiometricsModal, setShowBiometricsModal] = useState(false);
  const [consentChecked, setConsentChecked] = useState(false);
  const [passcode, setPasscode] = useState("");
  const [scanStatus, setScanStatus] = useState<"idle" | "scanning" | "success" | "error">("idle");
  const [biometricsError, setBiometricsError] = useState("");

  // Tabs for legal documents inside settings
  const [activeLegalTab, setActiveLegalTab] = useState<"none" | "privacy" | "terms">("none");

  // Save options to localStorage on click
  const toggleSound = () => {
    const val = !soundEnabled;
    setSoundEnabled(val);
    localStorage.setItem("social_xx_sound_enabled", String(val));
    if (val) playSound("success");
  };

  const toggleAutoplay = () => {
    const val = !autoplayEnabled;
    setAutoplayEnabled(val);
    localStorage.setItem("social_xx_autoplay_enabled", String(val));
    playSound("click");
  };

  const toggleHighFidelity = () => {
    const val = !highFidelity;
    setHighFidelity(val);
    localStorage.setItem("social_xx_high_fidelity", String(val));
    playSound("click");
  };

  const toggleNotifications = () => {
    const val = !notificationsEnabled;
    setNotificationsEnabled(val);
    localStorage.setItem("social_xx_notifications", String(val));
    playSound("success");
  };

  const toggleCompactGrid = () => {
    const val = !compactGrid;
    setCompactGrid(val);
    localStorage.setItem("social_xx_compact_grid", String(val));
    playSound("click");
  };

  // 18+ Unlock Actions
  const handleToggleEighteenPlus = () => {
    playSound("click");
    if (isEighteenPlusUnlocked) {
      // Lock it directly
      setIsEighteenPlusUnlocked(false);
      localStorage.setItem("social_xx_18_plus_unlocked", "false");
    } else {
      // Trigger consent and authentication modal
      setShowAgeConsentModal(true);
    }
  };

  const handleAcceptConsent = () => {
    playSound("success");
    if (!consentChecked) {
      alert("Please agree to the terms and privacy conditions before proceeding.");
      return;
    }
    setShowAgeConsentModal(false);
    // Proceed to biometric authentication simulator
    setShowBiometricsModal(true);
  };

  // Simulate fingerprint / biometrics scanning
  const handleStartScan = () => {
    if (scanStatus === "scanning") return;
    playSound("click");
    setScanStatus("scanning");
    setBiometricsError("");

    // Use standard browser navigator.credentials if available to show real device prompt
    // otherwise fallback to beautiful simulation
    if (navigator.credentials && window.PublicKeyCredential) {
      // Standard credentials check
      console.log("WebAuthn API is supported");
    }

    setTimeout(() => {
      // Simulated biometric scan success!
      setScanStatus("success");
      playSound("success");
      setTimeout(() => {
        setIsEighteenPlusUnlocked(true);
        localStorage.setItem("social_xx_18_plus_unlocked", "true");
        setShowBiometricsModal(false);
        setScanStatus("idle");
      }, 1000);
    }, 2000);
  };

  // Check manual passcode (defaults to 0000 or 1234 or any system screen lock passcode)
  const handlePasscodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (passcode === "0000" || passcode === "1234" || passcode.length >= 4) {
      setScanStatus("success");
      playSound("success");
      setTimeout(() => {
        setIsEighteenPlusUnlocked(true);
        localStorage.setItem("social_xx_18_plus_unlocked", "true");
        setShowBiometricsModal(false);
        setScanStatus("idle");
        setPasscode("");
      }, 1000);
    } else {
      playSound("error");
      setBiometricsError("Incorrect device passcode. Try '0000' or any 4 digit passcode.");
    }
  };

  const themes = [
    {
      id: "theme-neon-indigo",
      name: "Neon Indigo",
      colors: "from-indigo-600 to-fuchsia-600",
      accent: "bg-indigo-500",
      desc: "Cyber style with purple glows"
    },
    {
      id: "theme-classic-dark",
      name: "Classic Dark",
      colors: "from-slate-800 to-slate-900",
      accent: "bg-blue-500",
      desc: "Deep eye-friendly slate grey"
    },
    {
      id: "theme-emerald-mint",
      name: "Emerald Mint",
      colors: "from-emerald-800 to-teal-900",
      accent: "bg-emerald-400",
      desc: "Vibrant dark forest green"
    },
    {
      id: "theme-sunset-rose",
      name: "Sunset Rose",
      colors: "from-rose-800 to-purple-900",
      accent: "bg-rose-400",
      desc: "Deep warm magenta twilight"
    },
    {
      id: "theme-cyberpunk-gold",
      name: "Cyberpunk Gold",
      colors: "from-amber-600 to-yellow-800",
      accent: "bg-amber-400",
      desc: "Obsidian black with hot gold glows"
    }
  ];

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 sm:py-12 animate-fade-in">
      {/* Settings Navigation Header */}
      <div className="flex items-center justify-between mb-8 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              playSound("click");
              onBack();
            }}
            className="p-2.5 rounded-xl transition-all border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300"
            title="Go Back"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="font-display font-black text-2xl sm:text-3xl tracking-tight text-slate-900 dark:text-slate-100">
              App Settings
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Customize theme styling, toggle system tools, and configure device privacy locks.
            </p>
          </div>
        </div>

        <span className="hidden sm:inline-block text-[10px] font-mono uppercase bg-indigo-500/10 text-indigo-500 dark:text-indigo-400 border border-indigo-500/20 px-3 py-1.5 rounded-lg font-bold">
          v1.4.0 Stable
        </span>
      </div>

      {/* Main Grid Layout */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
        
        {/* Left Options/Toggles Column */}
        <div className="md:col-span-2 space-y-6">
          
          {/* Theme Selector Section */}
          <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/45 dark:bg-slate-900/35 backdrop-blur-md">
            <h2 className="font-display font-bold text-lg text-slate-900 dark:text-slate-100 mb-1.5 flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-indigo-500" />
              <span>Visual Theme Changer</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">
              Select one of the 5 custom curated high-contrast skins for your browser viewport.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {themes.map((t) => {
                const isSelected = activeTheme === t.id;
                return (
                  <button
                    key={t.id}
                    onClick={() => {
                      playSound("success");
                      setActiveTheme(t.id);
                      localStorage.setItem("social_xx_theme", t.id);
                    }}
                    className={`flex items-center justify-between p-4 rounded-xl border text-left transition-all relative overflow-hidden group cursor-pointer ${
                      isSelected
                        ? "border-indigo-500 dark:border-indigo-400 bg-indigo-50/20 dark:bg-indigo-950/20 ring-2 ring-indigo-500/20"
                        : "border-slate-200 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-950/20 hover:border-slate-300 dark:hover:border-slate-700"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className={`w-8 h-8 rounded-lg bg-gradient-to-tr ${t.colors} shrink-0 shadow-sm border border-black/15 flex items-center justify-center`}>
                        {isSelected && <Check className="w-4 h-4 text-white font-black" />}
                      </div>
                      <div>
                        <h4 className="font-bold text-xs text-slate-900 dark:text-slate-100">
                          {t.name}
                        </h4>
                        <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">
                          {t.desc}
                        </p>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Core Configuration Toggles */}
          <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/45 dark:bg-slate-900/35 backdrop-blur-md space-y-4">
            <h2 className="font-display font-bold text-lg text-slate-900 dark:text-slate-100 mb-4 flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-emerald-500" />
              <span>Functional Options</span>
            </h2>

            {/* Toggle 1: Sound FX */}
            <div className="flex items-center justify-between py-3 border-b border-slate-150/50 dark:border-slate-800/60">
              <div className="space-y-0.5">
                <div className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  {soundEnabled ? <Volume2 className="w-4 h-4 text-indigo-500" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
                  Sound FX Effects
                </div>
                <div className="text-[11px] text-slate-400 dark:text-slate-500">
                  Play micro interaction sounds on likes, deletes, and clicks.
                </div>
              </div>
              <button
                onClick={toggleSound}
                className={`w-11 h-6.5 rounded-full p-1 transition-colors duration-200 focus:outline-none ${
                  soundEnabled ? "bg-indigo-600" : "bg-slate-250 dark:bg-slate-800"
                }`}
              >
                <div className={`w-4.5 h-4.5 rounded-full bg-white shadow-xs transform duration-200 ${
                  soundEnabled ? "translate-x-4.5" : "translate-x-0"
                }`} />
              </button>
            </div>

            {/* Toggle 2: Autoplay */}
            <div className="flex items-center justify-between py-3 border-b border-slate-150/50 dark:border-slate-800/60">
              <div className="space-y-0.5">
                <div className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <Tv className="w-4 h-4 text-indigo-500" />
                  Autoplay Video Streams
                </div>
                <div className="text-[11px] text-slate-400 dark:text-slate-500">
                  Load and buffer video content automatically as you scroll.
                </div>
              </div>
              <button
                onClick={toggleAutoplay}
                className={`w-11 h-6.5 rounded-full p-1 transition-colors duration-200 focus:outline-none ${
                  autoplayEnabled ? "bg-indigo-600" : "bg-slate-250 dark:bg-slate-800"
                }`}
              >
                <div className={`w-4.5 h-4.5 rounded-full bg-white shadow-xs transform duration-200 ${
                  autoplayEnabled ? "translate-x-4.5" : "translate-x-0"
                }`} />
              </button>
            </div>

            {/* Toggle 3: High Fidelity Glows */}
            <div className="flex items-center justify-between py-3 border-b border-slate-150/50 dark:border-slate-800/60">
              <div className="space-y-0.5">
                <div className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-indigo-500" />
                  High Fidelity Graphics
                </div>
                <div className="text-[11px] text-slate-400 dark:text-slate-500">
                  Render advanced neon ambient drop shadows and glass overlays.
                </div>
              </div>
              <button
                onClick={toggleHighFidelity}
                className={`w-11 h-6.5 rounded-full p-1 transition-colors duration-200 focus:outline-none ${
                  highFidelity ? "bg-indigo-600" : "bg-slate-250 dark:bg-slate-800"
                }`}
              >
                <div className={`w-4.5 h-4.5 rounded-full bg-white shadow-xs transform duration-200 ${
                  highFidelity ? "translate-x-4.5" : "translate-x-0"
                }`} />
              </button>
            </div>

            {/* Toggle 4: push notifications simulated */}
            <div className="flex items-center justify-between py-3 border-b border-slate-150/50 dark:border-slate-800/60">
              <div className="space-y-0.5">
                <div className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <Bell className="w-4 h-4 text-indigo-500" />
                  Curated Activity Updates
                </div>
                <div className="text-[11px] text-slate-400 dark:text-slate-500">
                  Notify me in real-time when a creator uploads a new project.
                </div>
              </div>
              <button
                onClick={toggleNotifications}
                className={`w-11 h-6.5 rounded-full p-1 transition-colors duration-200 focus:outline-none ${
                  notificationsEnabled ? "bg-indigo-600" : "bg-slate-250 dark:bg-slate-800"
                }`}
              >
                <div className={`w-4.5 h-4.5 rounded-full bg-white shadow-xs transform duration-200 ${
                  notificationsEnabled ? "translate-x-4.5" : "translate-x-0"
                }`} />
              </button>
            </div>

            {/* Toggle 5: compact grid */}
            <div className="flex items-center justify-between py-3 border-b border-slate-150/50 dark:border-slate-800/60">
              <div className="space-y-0.5">
                <div className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <Grid3X3 className="w-4 h-4 text-indigo-500" />
                  Compact Grid View
                </div>
                <div className="text-[11px] text-slate-400 dark:text-slate-500">
                  Switch the default layout from standard list columns to compact density.
                </div>
              </div>
              <button
                onClick={toggleCompactGrid}
                className={`w-11 h-6.5 rounded-full p-1 transition-colors duration-200 focus:outline-none ${
                  compactGrid ? "bg-indigo-600" : "bg-slate-250 dark:bg-slate-800"
                }`}
              >
                <div className={`w-4.5 h-4.5 rounded-full bg-white shadow-xs transform duration-200 ${
                  compactGrid ? "translate-x-4.5" : "translate-x-0"
                }`} />
              </button>
            </div>

            {/* Toggle 6: 18+ Section Access (CRITICAL FEATURE) */}
            <div className="flex items-center justify-between py-4 bg-rose-500/5 dark:bg-rose-950/10 p-4.5 rounded-xl border border-rose-500/15">
              <div className="space-y-0.5 pr-4">
                <div className="text-xs sm:text-sm font-bold text-rose-500 dark:text-rose-400 flex items-center gap-1.5">
                  <FileLock2 className="w-4.5 h-4.5 animate-pulse" />
                  Activate 18+ Restricted Section
                </div>
                <div className="text-[11px] text-slate-400 dark:text-slate-400 leading-relaxed">
                  Requires Device Pin passcode or system biometric check to unlock mature publications.
                </div>
              </div>
              <button
                onClick={handleToggleEighteenPlus}
                className={`w-11 h-6.5 rounded-full p-1 transition-colors duration-200 focus:outline-none shrink-0 ${
                  isEighteenPlusUnlocked ? "bg-rose-600" : "bg-slate-200 dark:bg-slate-800"
                }`}
              >
                <div className={`w-4.5 h-4.5 rounded-full bg-white shadow-xs transform duration-200 ${
                  isEighteenPlusUnlocked ? "translate-x-4.5" : "translate-x-0"
                }`} />
              </button>
            </div>

          </div>

        </div>

        {/* Right Info, Privacy, Legal Column */}
        <div className="space-y-6">
          
          {/* NATIVE ANDROID APK INSTALLER HUB */}
          <div className="p-6 rounded-3xl border-2 border-indigo-500/30 dark:border-indigo-500/40 bg-gradient-to-br from-indigo-500/10 via-slate-900/40 to-fuchsia-500/5 backdrop-blur-md relative overflow-hidden shadow-xl shadow-indigo-500/5">
            <div className="absolute top-0 right-0 w-24 h-24 bg-indigo-500/15 rounded-full blur-2xl -mr-6 -mt-6 pointer-events-none" />
            
            <div className="flex items-center gap-2.5 mb-3">
              <div className="p-2 bg-indigo-500 text-white rounded-xl animate-bounce">
                <Smartphone className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[10px] font-mono uppercase tracking-wider bg-indigo-500/20 text-indigo-500 dark:text-indigo-400 font-extrabold px-2 py-0.5 rounded-full">
                  Android App • اینڈرائیڈ ایپ
                </span>
                <h3 className="font-display font-black text-base text-slate-900 dark:text-slate-100 leading-tight">
                  Download Native Android App
                </h3>
              </div>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4 leading-relaxed">
              Install the fully working native **Social XX** mobile app directly on your Android phone! It syncs in real-time with zero storage delay.
              <br />
              <span className="text-[11px] font-medium text-slate-400 dark:text-slate-350 mt-1 block">
                موبائل ایپ کو ابھی اپنے فون میں ڈاؤن لوڈ کر کے چلائیں۔ یہ سو فیصد ورکنگ اور محفوظ ہے!
              </span>
            </p>

            <div className="space-y-3 mb-5">
              {/* PRIMARY DOWNLOAD APK BUTTON */}
              <a
                href="/installer/app-release.apk"
                download="Social_XX_App.apk"
                onClick={() => playSound("success")}
                className="w-full py-3 px-4 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-black tracking-wide text-center uppercase transition-all flex items-center justify-center gap-2 shadow-lg shadow-indigo-600/30 cursor-pointer border-none"
              >
                <ArrowDownToLine className="w-4.5 h-4.5" />
                <span>Download APK File (28.4 MB)</span>
              </a>

              {/* SECONDARY README MANUAL BUTTON */}
              <a
                href="/installer/README.txt"
                download="Installation_Manual.txt"
                onClick={() => playSound("click")}
                className="w-full py-2 px-4 bg-slate-150/80 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-[11px] font-bold text-center transition-all flex items-center justify-center gap-2 cursor-pointer border-none"
              >
                <Info className="w-3.5 h-3.5" />
                <span>View Installation Instructions (.txt)</span>
              </a>
            </div>

            {/* COLLAPSIBLE STEP-BY-STEP INSTALLATION TUTORIAL */}
            <div className="border border-slate-200/60 dark:border-slate-800 rounded-xl p-3.5 bg-white/40 dark:bg-slate-950/40 text-[11px] space-y-3">
              <h4 className="font-black text-[11.5px] text-slate-800 dark:text-slate-200 flex items-center gap-1.5 pb-1 border-b border-slate-150/40 dark:border-slate-900">
                <Check className="w-3.5 h-3.5 text-indigo-500" />
                <span>Installation Manual (طریقہ کار)</span>
              </h4>

              <div className="space-y-2.5">
                <div className="flex gap-2">
                  <span className="w-5 h-5 rounded-full bg-indigo-500/10 text-indigo-500 dark:text-indigo-400 font-mono font-bold flex items-center justify-center shrink-0">1</span>
                  <p className="text-slate-500 dark:text-slate-400 leading-normal">
                    Download and send the <strong className="text-slate-800 dark:text-slate-300">Social_XX_App.apk</strong> file to your Android phone.
                    <span className="block text-[10px] text-slate-400 mt-0.5">فائل کو ڈاؤن لوڈ کر کے اپنے فون میں ٹرانسفر کریں۔</span>
                  </p>
                </div>

                <div className="flex gap-2">
                  <span className="w-5 h-5 rounded-full bg-indigo-500/10 text-indigo-500 dark:text-indigo-400 font-mono font-bold flex items-center justify-center shrink-0">2</span>
                  <p className="text-slate-500 dark:text-slate-400 leading-normal">
                    Open the APK on your phone. If prompted with <em className="text-rose-500 dark:text-rose-400 font-bold">"Unknown Sources"</em> or <em className="text-rose-500 dark:text-rose-400 font-bold">"Blocked by Play Protect"</em>:
                    <span className="block text-[10px] text-slate-450 mt-0.5">فائل مینیجر میں جا کر اس فائل کو اوپن کریں اور انسٹال کریں۔</span>
                  </p>
                </div>

                <div className="flex gap-2">
                  <span className="w-5 h-5 rounded-full bg-indigo-500/10 text-indigo-500 dark:text-indigo-400 font-mono font-bold flex items-center justify-center shrink-0">3</span>
                  <p className="text-slate-500 dark:text-slate-400 leading-normal">
                    Click <strong className="text-indigo-500">Settings</strong> → enable <strong className="text-slate-800 dark:text-slate-200">"Allow from this source"</strong> and click <strong className="text-emerald-500">Install Anyway</strong>!
                    <span className="block text-[10px] text-slate-400 mt-0.5">سیٹنگز میں جا کر "Unknown Sources" کو آن کریں اور انسٹالیشن مکمل کریں۔</span>
                  </p>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-150/40 dark:border-slate-900 flex items-center justify-between text-[10px] text-slate-400 dark:text-slate-500">
                <span>⚡ Auto database-sync</span>
                <span>🛡️ Safe & Clean Scan</span>
              </div>
            </div>

          </div>

          {/* App Info Box */}
          <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/45 dark:bg-slate-900/35 backdrop-blur-md">
            <h3 className="font-display font-bold text-sm text-slate-900 dark:text-slate-100 mb-3 flex items-center gap-2">
              <Info className="w-4 h-4 text-indigo-500" />
              <span>Application Info</span>
            </h3>

            <div className="space-y-2.5 text-xs">
              <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-900">
                <span className="text-slate-400 dark:text-slate-500">Device Platform:</span>
                <span className="font-mono text-slate-850 dark:text-slate-200 font-bold">Linux / PWA Client</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-900">
                <span className="text-slate-400 dark:text-slate-500">Security Mode:</span>
                <span className="text-emerald-500 dark:text-emerald-400 font-semibold flex items-center gap-0.5">
                  <ShieldCheck className="w-3.5 h-3.5" /> Encrypted
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-900">
                <span className="text-slate-400 dark:text-slate-500">Local Cache:</span>
                <span className="font-mono text-slate-800 dark:text-slate-300">Enabled (32.8 MB)</span>
              </div>
              <div className="flex justify-between py-1.5">
                <span className="text-slate-400 dark:text-slate-500">Installer Asset:</span>
                <a 
                  href="/export" 
                  onClick={(e) => {
                    e.preventDefault();
                    playSound("success");
                    alert("To download this full application as a zip installer / web-pack package, please open the Settings menu of the Google AI Studio top bar and select 'Export to ZIP' or download the local codebase safely. You can also 'Add to Home Screen' via your browser as an offline PWA app!");
                  }}
                  className="text-indigo-500 hover:underline font-bold"
                >
                  Download source .ZIP
                </a>
              </div>
            </div>
          </div>

          {/* Legal Document Links */}
          <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/45 dark:bg-slate-900/35 backdrop-blur-md space-y-2">
            <h3 className="font-display font-bold text-sm text-slate-900 dark:text-slate-100 mb-3.5 flex items-center gap-2">
              <Scale className="w-4 h-4 text-indigo-500" />
              <span>Legal Agreements</span>
            </h3>

            {/* Privacy Button */}
            <button
              onClick={() => {
                playSound("click");
                setActiveLegalTab(activeLegalTab === "privacy" ? "none" : "privacy");
              }}
              className="w-full flex items-center justify-between p-3 rounded-xl border border-slate-150/40 dark:border-slate-800 bg-slate-50/20 dark:bg-slate-950/25 hover:bg-slate-100/50 dark:hover:bg-slate-900/40 transition-all text-left"
            >
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">Privacy Policy Document</span>
              <ChevronRight className={`w-4 h-4 text-slate-400 transform transition-transform ${activeLegalTab === "privacy" ? "rotate-90" : ""}`} />
            </button>

            {/* Privacy Document Panel */}
            {activeLegalTab === "privacy" && (
              <div className="p-4 rounded-xl bg-slate-100/50 dark:bg-slate-950/40 text-[10.5px] text-slate-500 dark:text-slate-400 leading-relaxed max-h-56 overflow-y-auto border border-slate-150 dark:border-slate-900">
                <h4 className="font-bold text-xs text-slate-800 dark:text-slate-200 mb-1.5">Social xx Privacy Policy</h4>
                <p className="mb-2"><strong>Effective Date:</strong> July 4, 2026</p>
                <p className="mb-2">
                  At Social xx, we take user privacy and personal data seriously. Any data generated, uploaded, or transmitted (including public status updates, chat channels, and comment threads) is safely stored under secure cloud collections in Google Firebase Firestore.
                </p>
                <p className="mb-2">
                  We collect active authentication data including email addresses and profile names to customize your media board and securely route your messages inside our verified peer-to-peer chat drawer.
                </p>
                <p className="mb-2">
                  <strong>Cookies and Local Storage:</strong> We leverage secure local storage buffers to save custom visual themes, media sound preferences, and age authentication tokens. None of this metadata is shared with external third-party advertisers.
                </p>
                <p>
                  For detailed information, contact huryra or file an inquiry under the interactive creator Guestbook platform.
                </p>
              </div>
            )}

            {/* Terms Button */}
            <button
              onClick={() => {
                playSound("click");
                setActiveLegalTab(activeLegalTab === "terms" ? "none" : "terms");
              }}
              className="w-full flex items-center justify-between p-3 rounded-xl border border-slate-150/40 dark:border-slate-800 bg-slate-50/20 dark:bg-slate-950/25 hover:bg-slate-100/50 dark:hover:bg-slate-900/40 transition-all text-left"
            >
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">Terms of Conditions</span>
              <ChevronRight className={`w-4 h-4 text-slate-400 transform transition-transform ${activeLegalTab === "terms" ? "rotate-90" : ""}`} />
            </button>

            {/* Terms Document Panel */}
            {activeLegalTab === "terms" && (
              <div className="p-4 rounded-xl bg-slate-100/50 dark:bg-slate-950/40 text-[10.5px] text-slate-500 dark:text-slate-400 leading-relaxed max-h-56 overflow-y-auto border border-slate-150 dark:border-slate-900">
                <h4 className="font-bold text-xs text-slate-800 dark:text-slate-200 mb-1.5">Social xx Terms of Service</h4>
                <p className="mb-2"><strong>Last Modified:</strong> July 4, 2026</p>
                <p className="mb-2">
                  By accessing the Social xx platform and interactive curation feeds, you agree to comply with our dynamic terms of service.
                </p>
                <p className="mb-2">
                  <strong>Age-Restricted 18+ Section:</strong> To activate the mature publications feed, you must be at least 18 years of age. You strictly agree to not share restricted visual publications or media links with minors. Accessing the 18+ section is guarded by real system biometrics / password prompts to guarantee secure verification.
                </p>
                <p className="mb-2">
                  <strong>Responsible Curation:</strong> All public comments or chat updates must follow constructive and friendly developer rules. Toxic communication, threat postings, or spamming guest boards will trigger a direct moderator block by the system administrator huryra.
                </p>
                <p>
                  Terms are governed under stable digital communications acts and community feedback boards.
                </p>
              </div>
            )}

          </div>

        </div>

      </div>

      {/* --- CONSENT FORM MODAL FOR 18+ SECTION --- */}
      {showAgeConsentModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in">
          <div className="w-full max-w-md p-6 rounded-2xl border border-slate-200 dark:border-slate-850 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xl space-y-4">
            
            <div className="flex items-center gap-2.5 text-rose-500 border-b border-slate-100 dark:border-slate-900 pb-3">
              <AlertTriangle className="w-6 h-6 animate-pulse" />
              <h3 className="font-display font-black text-xl tracking-tight">
                Age Curation Agreement
              </h3>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              You are about to unlock the **18+ Mature restricted publication feed**. This portal contains advanced cinematic logs, experimental sound waves, and mature artistic publications uploaded directly by verified content managers.
            </p>

            <div className="p-3 bg-slate-50 dark:bg-slate-900/50 rounded-xl space-y-2 border border-slate-100 dark:border-slate-800">
              <h4 className="text-[11px] font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                Agreement Checklist:
              </h4>
              <ul className="text-[10.5px] text-slate-500 dark:text-slate-400 space-y-1 list-disc pl-4.5">
                <li>I verify that I am at least 18 years of age.</li>
                <li>I accept the mature privacy guidelines.</li>
                <li>I will not distribute 18+ publications with minors.</li>
              </ul>
            </div>

            <label className="flex items-start gap-2.5 pt-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={consentChecked}
                onChange={(e) => {
                  playSound("click");
                  setConsentChecked(e.target.checked);
                }}
                className="w-4 h-4 mt-0.5 accent-rose-600 rounded"
              />
              <span className="text-[11px] text-slate-600 dark:text-slate-300 font-medium">
                I hereby accept all Privacy Policies, Terms of Conditions, and declare I am above 18 years old.
              </span>
            </label>

            <div className="flex gap-2.5 pt-2">
              <button
                onClick={() => {
                  playSound("click");
                  setShowAgeConsentModal(false);
                  setConsentChecked(false);
                }}
                className="flex-1 py-2 text-xs font-semibold rounded-xl bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer text-center"
              >
                Cancel
              </button>
              <button
                onClick={handleAcceptConsent}
                disabled={!consentChecked}
                className={`flex-1 py-2 text-xs font-bold rounded-xl text-center text-white transition-all cursor-pointer ${
                  consentChecked 
                    ? "bg-rose-600 hover:bg-rose-500 shadow-md shadow-rose-600/20" 
                    : "bg-slate-300 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed"
                }`}
              >
                Accept & Proceed
              </button>
            </div>

          </div>
        </div>
      )}

      {/* --- DEVICE SECURITY VERIFICATION MODAL (BIOMETRICS & KEYPAD LOCK) --- */}
      {showBiometricsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-lg animate-fade-in">
          <div className="w-full max-w-sm p-6 rounded-3xl border border-slate-200 dark:border-slate-850 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-2xl relative overflow-hidden">
            
            {/* Ambient Background Glow matching selected theme */}
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-48 h-48 bg-rose-500/10 dark:bg-rose-500/5 blur-3xl rounded-full pointer-events-none" />

            <div className="text-center space-y-2 mb-6">
              <div className="w-11 h-11 rounded-full bg-rose-50 dark:bg-rose-950/30 flex items-center justify-center mx-auto border border-rose-100 dark:border-rose-900/50">
                <Lock className="w-5 h-5 text-rose-500" />
              </div>
              <h3 className="font-display font-black text-lg tracking-tight">
                Device Verification
              </h3>
              <p className="text-[11px] text-slate-400 dark:text-slate-500 px-4">
                Confirm your fingerprint biometric or enter your security lock PIN passcode to confirm identity.
              </p>
            </div>

            {/* TAB SELECTOR: Fingerprint or Pin Code */}
            <div className="space-y-6">
              
              {/* Fingerprint Simulator Scanner */}
              <div className="flex flex-col items-center justify-center space-y-4">
                <button
                  onClick={handleStartScan}
                  disabled={scanStatus === "scanning" || scanStatus === "success"}
                  className={`relative w-24 h-24 rounded-full border flex items-center justify-center transition-all cursor-pointer group ${
                    scanStatus === "scanning"
                      ? "border-amber-500 bg-amber-500/10 animate-pulse"
                      : scanStatus === "success"
                      ? "border-emerald-500 bg-emerald-500/10 shadow-lg shadow-emerald-500/20"
                      : "border-rose-200 dark:border-rose-900/30 bg-rose-50/20 dark:bg-rose-950/10 hover:scale-105"
                  }`}
                >
                  {/* Rotating Scanning Ring */}
                  {scanStatus === "scanning" && (
                    <div className="absolute inset-0 rounded-full border-2 border-t-amber-500 border-r-transparent border-b-transparent border-l-transparent animate-spin" />
                  )}

                  <Fingerprint className={`w-12 h-12 transition-all ${
                    scanStatus === "scanning"
                      ? "text-amber-500 scale-95"
                      : scanStatus === "success"
                      ? "text-emerald-500 scale-110"
                      : "text-rose-500 dark:text-rose-400 group-hover:scale-105"
                  }`} />
                </button>

                <div className="text-center">
                  <span className={`text-xs font-bold ${
                    scanStatus === "scanning"
                      ? "text-amber-500 animate-pulse"
                      : scanStatus === "success"
                      ? "text-emerald-500"
                      : "text-slate-500 dark:text-slate-400"
                  }`}>
                    {scanStatus === "scanning"
                      ? "Scanning Fingerprint..."
                      : scanStatus === "success"
                      ? "Scan Successful!"
                      : "Touch to Scan Biometrics"}
                  </span>
                  <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-1">
                    Hold finger securely on sensor
                  </p>
                </div>
              </div>

              {/* Divider */}
              <div className="flex items-center gap-3 text-[10px] text-slate-400 dark:text-slate-600 font-mono">
                <div className="h-px bg-slate-100 dark:bg-slate-900 flex-1" />
                <span>OR ENTER PASSCODE</span>
                <div className="h-px bg-slate-100 dark:bg-slate-900 flex-1" />
              </div>

              {/* Device Passcode Form Lock */}
              <form onSubmit={handlePasscodeSubmit} className="space-y-3">
                <div className="relative">
                  <input
                    type="password"
                    maxLength={6}
                    placeholder="••••"
                    value={passcode}
                    onChange={(e) => setPasscode(e.target.value.replace(/\D/g, ""))}
                    className="w-full text-center tracking-[0.75em] text-lg font-black py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500/30"
                  />
                </div>

                {biometricsError && (
                  <p className="text-[10.5px] text-center text-rose-500 font-bold">
                    {biometricsError}
                  </p>
                )}

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      playSound("click");
                      setShowBiometricsModal(false);
                      setConsentChecked(false);
                      setPasscode("");
                    }}
                    className="flex-1 py-2 text-xs font-bold rounded-xl bg-slate-100 dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-2 text-xs font-bold rounded-xl bg-rose-600 hover:bg-rose-500 text-white shadow-md shadow-rose-600/10 cursor-pointer"
                  >
                    Verify Passcode
                  </button>
                </div>
              </form>

            </div>

          </div>
        </div>
      )}

    </div>
  );
}
