import React from "react";
import { BadgeCheck, Check, Sparkles, Flame, Shield, Star } from "lucide-react";

interface VerifiedTickProps {
  styleName: string;
  className?: string;
}

export default function VerifiedTick({ styleName, className = "" }: VerifiedTickProps) {
  const normStyle = (styleName || "classic").toLowerCase();

  switch (normStyle) {
    case "neon":
      return (
        <div className={`relative flex items-center justify-center bg-cyan-500/10 dark:bg-cyan-500/20 backdrop-blur-md border border-cyan-400/30 rounded-full w-4.5 h-4.5 overflow-hidden select-none shrink-0 shadow-[0_0_8px_rgba(34,211,238,0.45)] ${className}`}>
          {/* Glitch chromatic layers */}
          <Check className="w-2.5 h-2.5 text-rose-500 absolute -translate-x-[0.5px] translate-y-[0.5px] opacity-70 stroke-[3px] animate-pulse" />
          <Check className="w-2.5 h-2.5 text-cyan-400 absolute translate-x-[0.5px] -translate-y-[0.5px] opacity-70 stroke-[3px]" />
          <Check className="w-2.5 h-2.5 text-white relative z-10 stroke-[3.5px]" />
        </div>
      );

    case "golden":
      return (
        <div className={`relative flex items-center justify-center bg-gradient-to-tr from-amber-500 via-yellow-400 to-yellow-300 rounded-full w-5 h-5 border border-amber-300 shadow-[0_0_10px_rgba(245,158,11,0.5)] overflow-hidden select-none shrink-0 ${className}`}>
          {/* Shimmer animation bar */}
          <div className="absolute inset-0 w-[200%] h-full bg-gradient-to-r from-transparent via-white/40 to-transparent -translate-x-full animate-[shimmer_2.5s_infinite_linear]" />
          <Check className="w-3 h-3 text-slate-900 relative z-10 stroke-[4px]" />
          <Star className="w-1.5 h-1.5 text-amber-900 absolute -bottom-0.5 right-0 animate-spin" style={{ animationDuration: "6s" }} />
        </div>
      );

    case "emerald":
      return (
        <div className={`relative flex items-center justify-center bg-emerald-500/15 dark:bg-emerald-500/25 border border-emerald-400/40 rounded-full w-4.5 h-4.5 select-none shrink-0 shadow-[0_0_8px_rgba(16,185,129,0.35)] ${className}`}>
          {/* Pulse ring waves */}
          <span className="absolute inset-0 rounded-full border border-emerald-400/30 animate-ping opacity-60 pointer-events-none" />
          <Check className="w-2.5 h-2.5 text-emerald-500 dark:text-emerald-400 stroke-[3.5px]" />
        </div>
      );

    case "mystic":
      return (
        <div className={`relative flex items-center justify-center bg-purple-600/20 border border-purple-400/40 rounded-full w-4.5 h-4.5 select-none shrink-0 shadow-[0_0_12px_rgba(168,85,247,0.5)] ${className}`}>
          <div className="absolute inset-0 rounded-full bg-radial-gradient from-transparent to-purple-500/10 animate-pulse" />
          <Sparkles className="w-2 h-2 text-purple-300 absolute -top-0.5 -right-0.5 animate-bounce" />
          <Check className="w-2.5 h-2.5 text-purple-300 stroke-[3.5px]" />
        </div>
      );

    case "ruby":
      return (
        <div className={`relative flex items-center justify-center bg-gradient-to-br from-rose-600 to-red-500 border border-rose-400 rounded-full w-4.5 h-4.5 select-none shrink-0 shadow-[0_0_10px_rgba(244,63,94,0.55)] ${className}`}>
          <Flame className="w-1.5 h-1.5 text-yellow-300 absolute -top-1 -left-0.5 rotate-12 animate-pulse" />
          <Check className="w-2.5 h-2.5 text-white stroke-[3.5px]" />
        </div>
      );

    case "rainbow":
      return (
        <div className={`relative flex items-center justify-center rounded-full w-5 h-5 border border-white/20 shadow-md overflow-hidden select-none shrink-0 bg-gradient-to-r from-red-500 via-yellow-500 via-green-500 via-blue-500 via-purple-500 to-red-500 bg-[length:200%_auto] animate-[bgflow_4s_linear_infinite] ${className}`}>
          <Check className="w-3 h-3 text-white stroke-[4px] drop-shadow-[0_1px_2px_rgba(0,0,0,0.5)]" />
        </div>
      );

    case "classic":
    default:
      return (
        <BadgeCheck className={`w-4 h-4 text-blue-500 fill-current shrink-0 filter drop-shadow-[0_1px_3px_rgba(59,130,246,0.3)] ${className}`} />
      );
  }
}
