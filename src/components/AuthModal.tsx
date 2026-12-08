import React, { useState, useEffect } from 'react';
import { CafeLogo } from './CafeLogo';
import { useAuth } from '../context/AuthContext';
import { X, ArrowLeft, CheckCircle2, AlertCircle, Mail, Eye, EyeOff, Lock, RefreshCw, ShieldCheck } from 'lucide-react';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialMode?: 'login' | 'signup' | 'forgot';
  noticeMessage?: string;
  onSuccess?: () => void;
  onOpenAdmin?: () => void;
}

type ForgotStep = 'enter_contact' | 'enter_otp' | 'new_password';

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  initialMode = 'login',
  noticeMessage,
  onSuccess,
  onOpenAdmin,
}) => {
  const {
    signInWithGoogle,
    loginWithCredentials,
    registerAccount,
    requestPasswordResetOtp,
    resetPasswordWithOtp,
  } = useAuth();

  const [isGoogleLoading, setIsGoogleLoading] = useState(false);

  const [mode, setMode] = useState<'login' | 'signup' | 'forgot'>(initialMode);
  const [forgotStep, setForgotStep] = useState<ForgotStep>('enter_contact');

  // Input states — ALL COMPLETELY BLANK BY DEFAULT!
  const [name, setName] = useState('');
  const [emailOrContact, setEmailOrContact] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Password visibility toggle
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // OTP flow states (ALL BLANK)
  const [generatedOtp, setGeneratedOtp] = useState('');
  const [enteredOtp, setEnteredOtp] = useState('');
  const [otpNotification, setOtpNotification] = useState<string | null>(null);

  // Feedback states
  const [errorMessage, setErrorMessage] = useState('');
  const [successToast, setSuccessToast] = useState('');

  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setErrorMessage('');
      setSuccessToast('');
    }
  }, [isOpen, initialMode]);

  if (!isOpen) return null;

  const resetForm = () => {
    setName('');
    setEmailOrContact('');
    setPassword('');
    setConfirmPassword('');
    setEnteredOtp('');
    setGeneratedOtp('');
    setOtpNotification(null);
    setErrorMessage('');
    setSuccessToast('');
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  // 1. STRICT LOG IN
  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    const cleanId = emailOrContact.trim();
    if (!cleanId) {
      setErrorMessage('Please enter your email or contact number.');
      return;
    }
    if (!password) {
      setErrorMessage('Please enter your password.');
      return;
    }

    const res = loginWithCredentials(cleanId, password);
    if (!res.success) {
      setErrorMessage(res.error || 'Login failed. Please verify your credentials.');
      return;
    }

    setSuccessToast(`Welcome back, ${res.user?.name}!`);
    setTimeout(() => {
      handleClose();
      if (onSuccess) onSuccess();
    }, 700);
  };

  // 2. STRICT SIGN UP
  const handleSignup = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    const cleanName = name.trim();
    const cleanId = emailOrContact.trim();

    if (!cleanName) {
      setErrorMessage('Please enter your real full name.');
      return;
    }
    if (!cleanId) {
      setErrorMessage('Please enter your email or contact number.');
      return;
    }
    if (!password) {
      setErrorMessage('Please create a password.');
      return;
    }
    if (password.length < 6) {
      setErrorMessage('Password must be at least 6 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage('Passwords do not match. Please re-enter.');
      return;
    }

    const res = registerAccount(cleanName, cleanId, password);
    if (!res.success) {
      setErrorMessage(res.error || 'Registration failed.');
      return;
    }

    setSuccessToast(`Account created successfully! Welcome, ${res.user?.name}!`);
    setTimeout(() => {
      handleClose();
      if (onSuccess) onSuccess();
    }, 700);
  };

  // 4. FORGOT PASSWORD - SEND OTP
  const handleSendOtp = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    const cleanId = emailOrContact.trim();
    if (!cleanId) {
      setErrorMessage('Please enter your registered email address or contact number.');
      return;
    }

    const res = requestPasswordResetOtp(cleanId);
    if (!res.success || !res.otp) {
      setErrorMessage(res.error || 'No registered account found with this email or contact number.');
      return;
    }

    setGeneratedOtp(res.otp);
    setOtpNotification(`White Haven Security OTP for ${cleanId}: [${res.otp}]`);
    setEnteredOtp(''); // Blank for the user to type
    setForgotStep('enter_otp');
  };

  // 5. FORGOT PASSWORD - VERIFY OTP
  const handleVerifyOtp = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    if (!enteredOtp.trim()) {
      setErrorMessage('Please enter the 6-digit OTP code.');
      return;
    }
    if (enteredOtp.trim() !== generatedOtp.trim()) {
      setErrorMessage('Invalid OTP code. Please enter the exact 6-digit code shown in the alert.');
      return;
    }

    setForgotStep('new_password');
    setOtpNotification(null);
  };

  // 6. FORGOT PASSWORD - SAVE NEW PASSWORD
  const handleSaveNewPassword = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    if (!password || password.length < 6) {
      setErrorMessage('New password must be at least 6 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage('Passwords do not match. Please re-enter.');
      return;
    }

    const res = resetPasswordWithOtp(emailOrContact, enteredOtp, generatedOtp, password);
    if (!res.success) {
      setErrorMessage(res.error || 'Failed to update password.');
      return;
    }

    setSuccessToast('Password successfully updated! You are now logged in.');
    setTimeout(() => {
      handleClose();
    }, 800);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-sm overflow-y-auto transition-opacity">
      <div className="relative w-full max-w-md max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[#E8DCCF] p-5 sm:p-8 shadow-2xl border border-[#D4C3B3]">
        {/* Top bar with Return Home button exactly as in the user's uploaded screenshot */}
        <div className="flex items-center justify-between mb-2">
          <button
            type="button"
            onClick={handleClose}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4C3B3] hover:bg-[#C5B3A1] px-3.5 py-1.5 text-xs font-semibold text-[#2C1810] shadow-sm transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Return Home</span>
          </button>

          <button
            onClick={handleClose}
            className="rounded-full p-1.5 text-[#5D4037] hover:bg-[#D4C3B3] transition-colors cursor-pointer"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Back navigation button if inside Forgot Password sub-steps */}
        {mode === 'forgot' && forgotStep !== 'enter_contact' && (
          <button
            onClick={() => {
              if (forgotStep === 'new_password') setForgotStep('enter_otp');
              else if (forgotStep === 'enter_otp') setForgotStep('enter_contact');
              setErrorMessage('');
            }}
            className="mt-1 flex items-center gap-1 text-xs font-semibold text-[#5D4037] hover:underline cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to previous step</span>
          </button>
        )}

        {/* Real SMS/Email OTP Alert notification banner */}
        {otpNotification && (
          <div className="my-3 flex items-start gap-2.5 rounded-xl bg-blue-50 border border-blue-300 p-3 text-xs text-blue-900 shadow-sm animate-fade-in">
            <Mail className="h-4 w-4 text-blue-700 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">White Haven Security Verification:</p>
              <p className="mt-0.5 font-mono font-semibold">{otpNotification}</p>
            </div>
          </div>
        )}

        {/* Success feedback */}
        {successToast && (
          <div className="my-3 flex items-center gap-2 rounded-xl bg-[#3E2723] p-3 text-xs font-semibold text-[#FAF7F2] shadow-md animate-fade-in">
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
            <span>{successToast}</span>
          </div>
        )}

        {/* Prominent Error Box */}
        {errorMessage && (
          <div className="my-3 flex items-start gap-2.5 rounded-xl bg-red-50 border border-red-300 p-3 text-xs text-red-900 shadow-sm animate-fade-in">
            <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
            <div className="flex-1">
              <span className="block font-bold">Authentication Notice:</span>
              <span className="text-red-800">{errorMessage}</span>

              {errorMessage.includes('SIGN UP') && mode === 'login' && (
                <button
                  type="button"
                  onClick={() => {
                    setMode('signup');
                    setErrorMessage('');
                  }}
                  className="mt-1.5 inline-block rounded-md bg-red-800 text-white px-3 py-1 text-[11px] font-bold hover:bg-red-900 transition-colors"
                >
                  Click here to SIGN UP →
                </button>
              )}
            </div>
          </div>
        )}

            {/* ========================================================
                VIEW 1: LOGIN (Matching screenshot 1792769185072_054fe8fd.jpg)
                Blank input fields, strictly validates against real registered accounts!
               ======================================================== */}
            {mode === 'login' && (
              <div className="flex flex-col items-center pt-2">
                <CafeLogo size="md" variant="stacked" />

                <h2 className="mt-3 font-display text-2xl font-bold tracking-wider text-[#2C1810] uppercase">
                  LOG IN
                </h2>

                {noticeMessage && (
                  <div className="mt-3 w-full rounded-2xl bg-amber-50 border border-amber-300/80 p-3 text-left flex items-start gap-2.5 shadow-xs">
                    <div className="w-6 h-6 rounded-full bg-amber-200/60 flex items-center justify-center shrink-0 mt-0.5 text-[#8C5332]">
                      <Lock className="w-3.5 h-3.5" />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-[#8C5332]">
                        Account Required to Order
                      </p>
                      <p className="text-[11px] text-[#6F4E37] mt-0.5 leading-snug">
                        {noticeMessage}
                      </p>
                    </div>
                  </div>
                )}

                <form onSubmit={handleLogin} className="mt-4 w-full space-y-3.5">
                  <div>
                    <label className="block text-xs font-medium text-[#4A2E1B] mb-1">
                      Email or Contact Number
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Email or Contact Number"
                      value={emailOrContact}
                      onChange={(e) => setEmailOrContact(e.target.value)}
                      className="w-full rounded-lg border border-[#C5B3A1] bg-[#FAF7F2] px-3.5 py-2.5 text-sm text-[#2C1810] placeholder-[#9E8B7A] focus:border-[#5D4037] focus:outline-none focus:ring-1 focus:ring-[#5D4037] shadow-inner"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#4A2E1B] mb-1">
                      Password
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        placeholder="Password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full rounded-lg border border-[#C5B3A1] bg-[#FAF7F2] pl-3.5 pr-10 py-2.5 text-sm text-[#2C1810] placeholder-[#9E8B7A] focus:border-[#5D4037] focus:outline-none focus:ring-1 focus:ring-[#5D4037] shadow-inner"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-2.5 text-[#7C6656] hover:text-[#2C1810]"
                        title={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {/* Log In Button matching pill screenshot */}
                  <button
                    type="submit"
                    className="w-full rounded-full bg-[#3D2517] hover:bg-[#2C1810] active:scale-[0.99] py-3 text-sm font-semibold text-[#FAF7F2] shadow-md transition-all duration-150 mt-1 cursor-pointer"
                  >
                    Log In
                  </button>
                </form>

                {/* Forgot Password Link */}
                <button
                  type="button"
                  onClick={() => {
                    setMode('forgot');
                    setForgotStep('enter_contact');
                    setErrorMessage('');
                  }}
                  className="mt-3 text-xs font-medium text-[#5D4037] hover:underline cursor-pointer"
                >
                  Forgot Password?
                </button>

                {/* Admin & Staff Portal Link (below Forgot Password) */}
                {onOpenAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      handleClose();
                      onOpenAdmin();
                    }}
                    className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#8C5332] hover:text-[#3D2517] hover:underline cursor-pointer transition-colors"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Admin & Staff Portal</span>
                  </button>
                )}

                {/* Divider */}
                <div className="relative my-4 w-full">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-[#C5B3A1]" />
                  </div>
                  <div className="relative flex justify-center text-xs">
                    <span className="bg-[#E8DCCF] px-2 text-[#7C6656]">or continue with</span>
                  </div>
                </div>

                {/* Google Login (Real Firebase Google OAuth) */}
                <button
                  type="button"
                  disabled={isGoogleLoading}
                  onClick={async () => {
                    setErrorMessage('');
                    setIsGoogleLoading(true);
                    const res = await signInWithGoogle();
                    setIsGoogleLoading(false);
                    if (!res.success) {
                      setErrorMessage(res.error || 'Google sign-in failed.');
                      return;
                    }
                    setSuccessToast(`Signed in with Google as ${res.user?.name}!`);
                    setTimeout(() => {
                      handleClose();
                      if (onSuccess) onSuccess();
                    }, 600);
                  }}
                  title={isGoogleLoading ? 'Connecting to Google...' : 'Continue with Google'}
                  className="w-full flex items-center justify-center gap-2.5 rounded-full bg-[#FAF7F2] hover:bg-white shadow-sm hover:shadow active:scale-[0.99] transition-all border border-[#D4C3B3] py-3 px-4 text-sm font-semibold text-[#2C1810] cursor-pointer disabled:opacity-60"
                >
                  {isGoogleLoading ? (
                    <RefreshCw className="h-4 w-4 text-[#8C5332] animate-spin shrink-0" />
                  ) : (
                    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24">
                      <path
                        fill="#4285F4"
                        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                      />
                    </svg>
                  )}
                  <span>{isGoogleLoading ? 'Connecting to Google...' : 'Continue with Google'}</span>
                </button>

                {/* Bottom link to Sign up */}
                <div className="mt-5 text-center text-xs text-[#5D4037]">
                  <span>Do you have an account? </span>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('signup');
                      setErrorMessage('');
                    }}
                    className="font-bold underline uppercase text-[#3E2723] hover:text-black tracking-wider cursor-pointer"
                  >
                    SIGN UP
                  </button>
                </div>
              </div>
            )}

            {/* ========================================================
                VIEW 2: SIGN UP (Registers REAL account)
                Completely BLANK inputs by default!
               ======================================================== */}
            {mode === 'signup' && (
              <div className="flex flex-col items-center pt-2">
                <CafeLogo size="sm" variant="stacked" />
                <h2 className="mt-2 font-display text-2xl font-bold tracking-wider text-[#2C1810] uppercase">
                  CREATE ACCOUNT
                </h2>
                <p className="text-xs text-[#6F4E37] text-center mt-0.5">
                  Sign up with your real name and email/number to save your orders & stamps.
                </p>

                {noticeMessage && (
                  <div className="mt-3 w-full rounded-2xl bg-amber-50 border border-amber-300/80 p-3 text-left flex items-start gap-2.5 shadow-xs">
                    <div className="w-6 h-6 rounded-full bg-amber-200/60 flex items-center justify-center shrink-0 mt-0.5 text-[#8C5332]">
                      <Lock className="w-3.5 h-3.5" />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-[#8C5332]">
                        Account Required to Order
                      </p>
                      <p className="text-[11px] text-[#6F4E37] mt-0.5 leading-snug">
                        {noticeMessage}
                      </p>
                    </div>
                  </div>
                )}

                <form onSubmit={handleSignup} className="mt-4 w-full space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-[#4A2E1B] mb-1">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Maria Santos"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full rounded-lg border border-[#C5B3A1] bg-[#FAF7F2] px-3.5 py-2 text-sm text-[#2C1810] placeholder-[#9E8B7A] focus:border-[#5D4037] focus:outline-none focus:ring-1 focus:ring-[#5D4037]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#4A2E1B] mb-1">
                      Email or Contact Number *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="0917xxxxxxx or your.email@domain.com"
                      value={emailOrContact}
                      onChange={(e) => setEmailOrContact(e.target.value)}
                      className="w-full rounded-lg border border-[#C5B3A1] bg-[#FAF7F2] px-3.5 py-2 text-sm text-[#2C1810] placeholder-[#9E8B7A] focus:border-[#5D4037] focus:outline-none focus:ring-1 focus:ring-[#5D4037]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#4A2E1B] mb-1">
                      Password (min 6 characters) *
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        placeholder="Create password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full rounded-lg border border-[#C5B3A1] bg-[#FAF7F2] pl-3.5 pr-10 py-2 text-sm text-[#2C1810] placeholder-[#9E8B7A] focus:border-[#5D4037] focus:outline-none focus:ring-1 focus:ring-[#5D4037]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-2 text-[#7C6656] hover:text-[#2C1810]"
                        title={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#4A2E1B] mb-1">
                      Confirm Password *
                    </label>
                    <div className="relative">
                      <input
                        type={showConfirmPassword ? 'text' : 'password'}
                        required
                        placeholder="Re-enter password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        className="w-full rounded-lg border border-[#C5B3A1] bg-[#FAF7F2] pl-3.5 pr-10 py-2 text-sm text-[#2C1810] placeholder-[#9E8B7A] focus:border-[#5D4037] focus:outline-none focus:ring-1 focus:ring-[#5D4037]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                        className="absolute right-3 top-2 text-[#7C6656] hover:text-[#2C1810]"
                        title={showConfirmPassword ? 'Hide password' : 'Show password'}
                      >
                        {showConfirmPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="w-full rounded-full bg-[#3D2517] hover:bg-[#2C1810] py-3 text-sm font-semibold text-[#FAF7F2] shadow-md transition-all mt-2 cursor-pointer"
                  >
                    Create Account
                  </button>
                </form>

                <div className="mt-4 text-center text-xs text-[#5D4037]">
                  <span>Already have an account? </span>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setErrorMessage('');
                    }}
                    className="font-bold underline uppercase text-[#3E2723] hover:text-black tracking-wider cursor-pointer"
                  >
                    LOG IN
                  </button>
                </div>
              </div>
            )}

            {/* ========================================================
                VIEW 3: FORGOT PASSWORD FLOW
                Completely BLANK inputs, real validation!
               ======================================================== */}
            {mode === 'forgot' && (
              <div className="flex flex-col items-center pt-2">
                {/* Step 3.1: Enter Email or Contact Number (matches 861420749) */}
                {forgotStep === 'enter_contact' && (
                  <div className="w-full">
                    <h2 className="font-display text-2xl font-bold tracking-wider text-[#2C1810] text-center uppercase">
                      FORGOT PASSWORD
                    </h2>
                    <p className="text-center text-xs text-[#5D4037] mt-1 mb-4">
                      Enter your registered email address or contact number to verify your account
                    </p>

                    <form onSubmit={handleSendOtp} className="mt-2 space-y-4">
                      <div>
                        <label className="block text-sm font-semibold text-[#2C1810] mb-2">
                          Email Address or Contact Number
                        </label>
                        <input
                          type="text"
                          required
                          value={emailOrContact}
                          onChange={(e) => setEmailOrContact(e.target.value)}
                          placeholder="e.g. 0917xxxxxxx or email@domain.com"
                          className="w-full rounded-md border border-[#D4C3B3] bg-white px-3.5 py-3 text-base text-[#2C1810] focus:border-[#2C1810] focus:outline-none shadow-sm"
                          autoFocus
                        />
                      </div>

                      <button
                        type="submit"
                        className="w-full rounded-md bg-[#2C2C2C] hover:bg-[#1A1A1A] py-3 text-sm font-semibold text-white shadow transition-all cursor-pointer"
                      >
                        send OTP
                      </button>
                    </form>
                  </div>
                )}

                {/* Step 3.2: Enter OTP (matches 858227318) */}
                {forgotStep === 'enter_otp' && (
                  <div className="w-full">
                    <h2 className="font-display text-2xl font-bold tracking-wider text-[#2C1810] text-center uppercase">
                      FORGOT PASSWORD
                    </h2>
                    <p className="text-center text-xs text-[#5D4037] mt-1 mb-4">
                      Enter the 6-digit security OTP code for <strong>{emailOrContact}</strong>
                    </p>

                    <form onSubmit={handleVerifyOtp} className="space-y-4">
                      <div>
                        <label className="block text-sm font-semibold text-[#2C1810] mb-2">
                          OTP
                        </label>
                        <input
                          type="text"
                          required
                          value={enteredOtp}
                          onChange={(e) => setEnteredOtp(e.target.value)}
                          placeholder="Enter 6-digit code"
                          maxLength={6}
                          className="w-full rounded-md border border-[#D4C3B3] bg-white px-3.5 py-3 text-center tracking-[0.4em] text-lg font-bold text-[#2C1810] focus:border-[#2C1810] focus:outline-none shadow-sm"
                          autoFocus
                        />
                      </div>

                      <button
                        type="submit"
                        className="w-full rounded-md bg-[#2C2C2C] hover:bg-[#1A1A1A] py-3 text-sm font-semibold text-white shadow transition-all cursor-pointer"
                      >
                        Confirm
                      </button>
                    </form>
                  </div>
                )}

                {/* Step 3.3: Enter New Password (matches 857155021) */}
                {forgotStep === 'new_password' && (
                  <div className="w-full">
                    <h2 className="font-display text-2xl font-bold tracking-wider text-[#2C1810] text-center uppercase">
                      NEW PASSWORD
                    </h2>
                    <p className="text-center text-xs text-[#5D4037] mt-1 mb-4">
                      Create your new secure password for <strong>{emailOrContact}</strong>
                    </p>

                    <form onSubmit={handleSaveNewPassword} className="space-y-4">
                      <div>
                        <label className="block text-sm font-semibold text-[#2C1810] mb-2">
                          Password
                        </label>
                        <input
                          type="password"
                          required
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Enter new password"
                          className="w-full rounded-md border border-[#D4C3B3] bg-white px-3.5 py-3 text-base text-[#2C1810] focus:border-[#2C1810] focus:outline-none shadow-sm"
                          autoFocus
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-semibold text-[#2C1810] mb-2">
                          Confirm Password
                        </label>
                        <input
                          type="password"
                          required
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="Confirm new password"
                          className="w-full rounded-md border border-[#D4C3B3] bg-white px-3.5 py-3 text-base text-[#2C1810] focus:border-[#2C1810] focus:outline-none shadow-sm"
                        />
                      </div>

                      <button
                        type="submit"
                        className="w-full rounded-md bg-[#2C2C2C] hover:bg-[#1A1A1A] py-3 text-sm font-semibold text-white shadow transition-all cursor-pointer"
                      >
                        Confirm
                      </button>
                    </form>
                  </div>
                )}
              </div>
            )}
      </div>
    </div>
  );
};
