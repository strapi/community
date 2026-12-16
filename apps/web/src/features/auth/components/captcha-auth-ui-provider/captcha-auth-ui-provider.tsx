"use client";

import { AuthUIProvider } from "@daveyplate/better-auth-ui";
import { useAuthUIProviderProps } from "../../lib/use-auth-ui-props";

/**
 * Shadows the root <AuthUIProvider> with the same config plus `captcha`, for
 * views whose forms hit an endpoint the CMS's `captcha()` plugin guards
 * (sign-in, forgot-password, the account security tab's "set password").
 * Kept off the root provider so Google's script only loads where it's needed.
 * Views that nest their own provider (e.g. <SignUpAuthView>) pass
 * `{ captcha: true }` to `useAuthUIProviderProps` themselves.
 */
export function CaptchaAuthUIProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const authUIProviderProps = useAuthUIProviderProps({ captcha: true });

  return <AuthUIProvider {...authUIProviderProps}>{children}</AuthUIProvider>;
}
