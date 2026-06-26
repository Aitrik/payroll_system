"use client";

import { useState } from "react";
import { motion } from "motion/react";
import { Eye, EyeOff, Circle, Chrome } from "lucide-react";
import { useLink, useNotification, useRefineOptions, useRegister } from "@refinedev/core";

const VIDEO_URL =
  "https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260506_081238_406ed0e3-5d83-436e-a512-0bbff7ec5b95.mp4";

const fadeUp = { hidden: { opacity: 0, y: 10 }, show: { opacity: 1, y: 0, transition: { duration: 0.5 } } };
const stagger = { show: { transition: { staggerChildren: 0.15, delayChildren: 0.2 } } };

/* ── Sub-components ─────────────────────────────────────── */

function StepItem({ number, text, active }: { number: number; text: string; active?: boolean }) {
  return (
    <div
      className={`flex items-center gap-3 rounded-2xl px-4 py-3 border transition-all ${
        active ? "bg-white text-black border-white" : "bg-[#1A1A1A] text-white border-transparent"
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

function SocialButton({ icon: Icon, label, onClick }: { icon: React.ElementType; label: string; onClick?: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 shadow-sm transition hover:bg-gray-50 active:scale-[0.98]"
    >
      <Icon className="h-4 w-4" />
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
  helper,
}: {
  label: string;
  placeholder: string;
  type?: string;
  value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  required?: boolean;
  suffix?: React.ReactNode;
  helper?: string;
}) {
  return (
    <div className="flex flex-col gap-1">
      <label className="text-sm font-medium text-gray-700">{label}</label>
      <div className="relative">
        <input
          type={type}
          placeholder={placeholder}
          value={value}
          onChange={onChange}
          required={required}
          className="h-10 w-full rounded-xl border border-gray-300 bg-gray-50 px-4 text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-gray-900/20 transition"
        />
        {suffix && <div className="absolute right-3 top-1/2 -translate-y-1/2">{suffix}</div>}
      </div>
      {helper && <p className="text-xs text-gray-400">{helper}</p>}
    </div>
  );
}

/* ── Main Component ─────────────────────────────────────── */

export const SignUpForm = () => {
  const [companyName, setCompanyName] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const { open } = useNotification();
  const Link = useLink();
  const { mutate: register } = useRegister();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirmPassword) {
      open?.({ type: "error", message: "Passwords don't match", description: "Please make sure both password fields match." });
      return;
    }
    setIsLoading(true);
    register(
      { email, password, companyName, firstName, lastName },
      { onSettled: () => setIsLoading(false) },
    );
  };

  return (
    <main className="flex min-h-screen w-full bg-black selection:bg-white/30 p-2 transition-all duration-500 lg:h-screen lg:overflow-hidden lg:p-4">
      {/* ── Left Column ── */}
      <motion.div
        className="relative hidden w-[52%] flex-col items-center justify-end pb-32 px-12 rounded-3xl overflow-hidden shadow-2xl h-full lg:flex"
        initial="hidden"
        animate="show"
        variants={stagger}
      >
        <video autoPlay muted loop playsInline className="absolute inset-0 h-full w-full object-cover">
          <source src={VIDEO_URL} type="video/mp4" />
        </video>

        <div className="relative z-10 w-full max-w-xs space-y-8">
          <motion.div variants={fadeUp} className="flex items-center gap-2 text-white">
            <Circle className="h-5 w-5 fill-white text-white" />
            <span className="text-xl font-semibold tracking-tight">Kompkon</span>
          </motion.div>

          <motion.div variants={fadeUp} className="space-y-2 text-white">
            <h1 className="text-4xl font-medium tracking-tight whitespace-nowrap">Join Kompkon</h1>
            <p className="text-white/60 text-sm leading-relaxed px-4">
              Follow these 3 quick steps to set up your payroll portal.
            </p>
          </motion.div>

          <motion.div variants={fadeUp} className="space-y-2">
            <StepItem number={1} text="Register your company" active />
            <StepItem number={2} text="Configure your team" />
            <StepItem number={3} text="Run your first payroll" />
          </motion.div>
        </div>
      </motion.div>

      {/* ── Right Column ── */}
      <div className="flex flex-1 flex-col items-center justify-center py-4 px-4 sm:px-12 lg:px-16 xl:px-24 overflow-y-auto">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.8, ease: "easeOut" }}
          className="w-full max-w-xl space-y-3 bg-white rounded-3xl p-6 shadow-xl"
        >
        


          <form onSubmit={handleSubmit} className="space-y-2.5">
            <InputGroup
              label="Company Name"
              placeholder="Acme Pvt Ltd"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              required
            />

            <div className="grid grid-cols-2 gap-4">
              <InputGroup
                label="First Name"
                placeholder="John"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                required
              />
              <InputGroup
                label="Last Name"
                placeholder="Doe"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                required
              />
            </div>

            <InputGroup
              label="Work Email"
              placeholder="john@acme.com"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />

            <InputGroup
              label="Password"
              placeholder="Min. 8 characters"
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              helper="Requires at least 8 symbols."
              suffix={
                <button type="button" onClick={() => setShowPassword((v) => !v)} className="text-gray-400 hover:text-gray-600 transition">
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              }
            />

            <InputGroup
              label="Confirm Password"
              placeholder="Repeat password"
              type={showConfirm ? "text" : "password"}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
              suffix={
                <button type="button" onClick={() => setShowConfirm((v) => !v)} className="text-gray-400 hover:text-gray-600 transition">
                  {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              }
            />

            <button
              type="submit"
              disabled={isLoading}
              className="mt-1 h-11 w-full rounded-xl cursor-pointer bg-gray-900 text-white font-semibold hover:bg-gray-800 active:scale-[0.98] transition-all disabled:opacity-60"
            >
              {isLoading ? "Creating account…" : "Create Account"}
            </button>
          </form>

          <p className="text-center text-sm text-gray-400">
            Already have an account?{" "}
            <Link to="/login" className="font-semibold text-gray-900 hover:underline">
              Sign in
            </Link>
          </p>
        </motion.div>
      </div>
    </main>
  );
};

SignUpForm.displayName = "SignUpForm";
