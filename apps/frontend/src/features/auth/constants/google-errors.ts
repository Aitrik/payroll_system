/** Codes the backend adds to the sign-in address when Google sign-in fails. */
export const GOOGLE_ERRORS: Record<string, string> = {
  google_not_registered: "No account uses this Google email. Ask your admin to add you, or sign in with your password.",
  google_cancelled: "Google sign-in was cancelled.",
  google_exchange_failed: "Google sign-in isn't set up correctly. Tell your administrator.",
  google_userinfo_failed: "Google didn't return your profile. Please try again.",
  google_failed: "Google sign-in failed. Please try again.",
  google_expired: "This Google sign-in expired or was not started here. Please try again.",
  google_unverified: "Google has not verified this email address.",
  google_mfa_required: "This account uses an authentication code. Sign in with your email and password.",
  account_inactive: "Your account is inactive. Contact your administrator.",
};
