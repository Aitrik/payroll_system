"use client";

import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { motion } from "motion/react";
import { Eye, EyeOff, Circle, Chrome, AlertCircle } from "lucide-react";
import { useLink, useLogin, useRefineOptions } from "@refinedev/core";

const VIDEO_URL =
  "https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260506_081238_406ed0e3-5d83-436e-a512-0bbff7ec5b95.mp4";

const OAUTH_ERRORS: Record<string, string> = {
  google_not_registered:
    "No account found for this Google email. Ask your admin to add you, or sign in with your password.",
  google_cancelled: "Google sign-in was cancelled.",
  google_exchange_failed: "Google could not complete the sign-in handshake. The client ID, secret, or redirect URI is likely misconfigured.",
  google_userinfo_failed: "Google returned a token, but the profile lookup failed. This is usually a Google API or network problem.",
  google_failed: "Google sign-in failed. Please try again.",
  account_inactive: "Your account is inactive. Contact your administrator.",
};

const fadeUp = {
  hidden: { opacity: 0, y: 10 },
  show: { opacity: 1, y: 0, transition: { duration: 0.5 } },
};
const stagger = {
  show: { transition: { staggerChildren: 0.15, delayChildren: 0.2 } },
};

/* ── Sub-components ─────────────────────────────────────── */

function StepItem({
  number,
  text,
  active,
}: {
  number: number;
  text: string;
  active?: boolean;
}) {
  return (
    <div
      className={`flex items-center gap-3 rounded-2xl px-4 py-3 border transition-all ${
        active
          ? "bg-white text-black border-white"
          : "bg-[#1A1A1A] text-white border-transparent"
      }`}
    >
      <span
        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
          active ? "bg-black text-white" : "bg-white/10 text-white/40"
        }`}
      >
        {number}
      </span>
      <span className="text-sm font-medium">{text}</span>
    </div>
  );
}

function SocialButton({
  label,
  onClick,
}: {
  icon: React.ElementType;
  label: string;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center justify-center cursor-pointer gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 shadow-sm transition hover:bg-gray-50 active:scale-[0.98]"
    >
      <img
        src="/images/google-icon-logo-svgrepo-com.svg"
        alt="Google"
        className="h-4 w-4"
      />
      {label}
    </button>
  );
}

function InputGroup({
  label,
  placeholder,
  type = "text",
  value,
  onChange,
  required,
  suffix,
}: {
  label: string;
  placeholder: string;
  type?: string;
  value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  required?: boolean;
  suffix?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-sm font-medium text-gray-700">{label}</label>
      <div className="relative">
        <input
          type={type}
          placeholder={placeholder}
          value={value}
          onChange={onChange}
          required={required}
          className="h-11 w-full rounded-xl border border-gray-300 bg-gray-50 px-4 text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-gray-900/20 transition"
        />
        {suffix && (
          <div className="absolute right-3 top-1/2 -translate-y-1/2">
            {suffix}
          </div>
        )}
      </div>
    </div>
  );
}

/* ── Main Component ─────────────────────────────────────── */

export const SignInForm = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [searchParams] = useSearchParams();

  const Link = useLink();
  const { mutate: login } = useLogin();

  const oauthError = searchParams.get("error");
  const oauthErrorMsg = oauthError
    ? OAUTH_ERRORS[oauthError] ?? "Authentication failed. Please try again."
    : null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    login({ email, password });
  };

  return (
    <main className="flex min-h-screen w-full bg-gradient-to-br from-black via-black/80 to-gray-900 selection:bg-white/30 p-2 transition-all duration-500 lg:h-screen lg:overflow-hidden lg:p-4">
      {/* ── Left Column ── */}
      <motion.div
        className="relative hidden w-[52%] flex-col items-center justify-end pb-32 px-12 rounded-3xl overflow-hidden shadow-2xl h-full lg:flex"
        initial="hidden"
        animate="show"
        variants={stagger}
      >
        <video
          autoPlay
          muted
          loop
          playsInline
          className="absolute inset-0 h-full w-full object-cover"
        >
          <source src={VIDEO_URL} type="video/mp4" />
        </video>

        <div className="relative z-10 w-full max-w-xs space-y-8">
          <motion.div
            variants={fadeUp}
            className="flex items-center gap-2 text-white"
          >
            <Circle className="h-5 w-5 fill-white text-white" />
            <span className="text-xl font-semibold tracking-tight">
              Kompkon
            </span>
          </motion.div>

          <motion.div variants={fadeUp} className="space-y-2 text-white">
            <h1 className="text-4xl font-medium tracking-tight whitespace-nowrap">
              Welcome Back
            </h1>
            <p className="text-white/60 text-sm leading-relaxed px-4">
              Sign in to manage your company's payroll seamlessly.
            </p>
          </motion.div>

          <motion.div variants={fadeUp} className="space-y-2">
            <StepItem number={1} text="Enter your credentials" active />
            <StepItem number={2} text="Verify your identity" />
            <StepItem number={3} text="Access your dashboard" />
          </motion.div>
        </div>
      </motion.div>

      {/* ── Right Column ── */}
      <div className="flex flex-1 flex-col items-center justify-center py-12 lg:py-6 px-4 sm:px-12 lg:px-16 xl:px-24 overflow-y-auto lg:overflow-hidden">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.8, ease: "easeOut" }}
          className="w-full max-w-xl space-y-8 lg:space-y-6 bg-white rounded-3xl p-8 sm:p-10 shadow-xl"
        >
          {oauthErrorMsg && (
            <div className="flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-600">
              <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
              <span>{oauthErrorMsg}</span>
            </div>
          )}

          <SocialButton
            icon={Chrome}
            label="Continue with Google"
            onClick={() => login({ providerName: "google" })}
          />

          <div className="relative flex items-center gap-4">
            <div className="flex-1 border-t border-gray-100" />
            <span className="bg-white px-4 text-xs font-medium uppercase tracking-widest text-gray-400">
              Or
            </span>
            <div className="flex-1 border-t border-gray-100" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <InputGroup
              label="Email"
              placeholder="you@company.com"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            <InputGroup
              label="Password"
              placeholder="Your password"
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              suffix={
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="text-gray-400 hover:text-gray-600 transition"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              }
            />

            <div className="flex justify-end">
              <Link
                to="/forgot-password"
                className="text-xs text-gray-400 hover:text-gray-700 transition"
              >
                Forgot password?
              </Link>
            </div>

            <button
              type="submit"
              className="mt-4 py-2.5 w-full rounded-xl cursor-pointer bg-gray-900 text-white font-semibold hover:bg-gray-800 active:scale-[0.98] transition-all"
            >
              Sign In
            </button>
          </form>

          <p className="text-center text-sm text-gray-400">
            No account?{" "}
            <Link
              to="/register"
              className="font-semibold text-gray-900 hover:underline"
            >
              Create one
            </Link>
          </p>
        </motion.div>
      </div>
    </main>
  );
};

SignInForm.displayName = "SignInForm";
