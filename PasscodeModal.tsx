import React, { useState } from "react";
import { X, Lock, Eye, EyeOff, CheckCircle, AlertCircle } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

interface PasscodeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (passcode: string) => boolean; // Returns true if passcode is correct
}

export default function PasscodeModal({ isOpen, onClose, onSubmit }: PasscodeModalProps) {
  const [passcode, setPasscode] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState(false);
  const [shake, setShake] = useState(false);
  const [success, setSuccess] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(false);

    const isCorrect = onSubmit(passcode);
    if (isCorrect) {
      setSuccess(true);
      setTimeout(() => {
        setSuccess(false);
        setPasscode("");
        onClose();
      }, 800);
    } else {
      setError(true);
      setShake(true);
      setTimeout(() => setShake(false), 500); // Reset shake state after animation
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          
          {/* Backdrop Overlay */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs cursor-pointer"
          />

          {/* Dialog Body */}
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 15 }}
            animate={{ 
              opacity: 1, 
              scale: 1, 
              y: 0,
              x: shake ? [-10, 10, -10, 10, -5, 5, 0] : 0
            }}
            exit={{ opacity: 0, scale: 0.95, y: 15 }}
            transition={{ duration: shake ? 0.4 : 0.25 }}
            className="relative w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl z-10 text-slate-900 dark:text-slate-100"
          >
            {/* Close Button */}
            <button
              id="close-passcode-modal"
              onClick={onClose}
              className="absolute top-4 right-4 p-1.5 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Modal Header */}
            <div className="flex flex-col items-center text-center mb-6">
              <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/50 flex items-center justify-center text-indigo-600 dark:text-indigo-400 mb-3">
                <Lock className="w-6 h-6" />
              </div>
              <h3 className="font-display font-bold text-xl tracking-tight">Admin Gate</h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                Enter your administrative security password to gain control.
              </p>
            </div>

            {/* Input Form */}
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="relative">
                <input
                  id="passcode-input"
                  type={showPassword ? "text" : "password"}
                  placeholder="Enter Passcode..."
                  value={passcode}
                  onChange={(e) => {
                    setPasscode(e.target.value);
                    if (error) setError(false);
                  }}
                  autoFocus
                  className={`w-full px-4 py-3 rounded-xl border text-center font-mono tracking-widest text-lg bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 transition-all ${
                    error
                      ? "border-red-500 focus:ring-red-500/20"
                      : success
                      ? "border-green-500 focus:ring-green-500/20"
                      : "border-slate-200 dark:border-slate-800 focus:ring-indigo-500/50 dark:focus:ring-indigo-400/30"
                  }`}
                />
                
                {/* Toggle Password Visibility */}
                <button
                  id="toggle-passcode-visibility"
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4.5 h-4.5" /> : <Eye className="w-4.5 h-4.5" />}
                </button>
              </div>

              {/* Status Alert Box */}
              <AnimatePresence mode="wait">
                {error && (
                  <motion.div
                    initial={{ opacity: 0, y: -5 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="flex items-center gap-2 text-sm text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/20 p-3 rounded-xl border border-red-100 dark:border-red-950/50"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span className="font-medium">Access Denied! Password is incorrect.</span>
                  </motion.div>
                )}

                {success && (
                  <motion.div
                    initial={{ opacity: 0, y: -5 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="flex items-center gap-2 text-sm text-green-600 dark:text-green-400 bg-green-50 dark:bg-green-950/20 p-3 rounded-xl border border-green-100 dark:border-green-950/50"
                  >
                    <CheckCircle className="w-4 h-4 shrink-0" />
                    <span className="font-medium">Access Granted! Loading Admin...</span>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Action Buttons */}
              <button
                id="submit-passcode-btn"
                type="submit"
                disabled={!passcode || success}
                className="w-full py-3 bg-indigo-600 hover:bg-indigo-500 text-white dark:bg-indigo-500 dark:hover:bg-indigo-400 rounded-xl font-semibold tracking-wide shadow-md shadow-indigo-600/10 hover:shadow-lg hover:shadow-indigo-600/20 active:scale-98 transition-all disabled:opacity-50 disabled:pointer-events-none cursor-pointer"
              >
                Authenticate
              </button>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
