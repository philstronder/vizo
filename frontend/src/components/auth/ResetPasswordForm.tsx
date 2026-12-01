"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AuthShell } from "./AuthShell";
import { FieldGroup, Input } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { useAuth } from "@/lib/auth-context";
import { useI18n } from "@/i18n/I18nProvider";
import { ApiError } from "@/lib/api";
import { errorMessage } from "@/lib/error-message";
import { storeHref, useStoreMode } from "@/lib/store-mode";

// Opened from a password reset link an admin sent; `token` comes from it.
export function ResetPasswordForm({ token }: { token?: string }) {
  const router = useRouter();
  const storeId = useStoreMode();
  const { resetPassword } = useAuth();
  const { locale, t } = useI18n();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [linkInvalid, setLinkInvalid] = useState(!token);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (password !== confirmation) {
      setError(t.auth.resetPassword.mismatch);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await resetPassword(token!, password);
      router.push(storeId ? storeHref(storeId) : "/");
    } catch (err) {
      if (err instanceof ApiError && err.code === "reset_link_invalid") setLinkInvalid(true);
      setError(errorMessage(err, t, locale, t.auth.resetPassword.error));
    } finally {
      setSubmitting(false);
    }
  }

  const footer = (
    <Link href="/login" className="font-semibold text-brand-600 hover:underline">
      {t.auth.resetPassword.backToSignIn}
    </Link>
  );

  // There's no self-service way to get a new link yet: an admin makes one with
  // `npm run user:reset-link`, so the page just says to ask for it.
  if (linkInvalid) {
    return (
      <AuthShell
        title={t.auth.resetPassword.title}
        subtitle={error ?? t.auth.resetPassword.missingToken}
        footer={null}
      >
        <Button href="/login" fullWidth>
          {t.auth.resetPassword.backToSignIn}
        </Button>
      </AuthShell>
    );
  }

  return (
    <AuthShell title={t.auth.resetPassword.title} subtitle={t.auth.resetPassword.subtitle} footer={footer}>
      <form onSubmit={handleSubmit}>
        <FieldGroup label={t.auth.resetPassword.newPassword} htmlFor="new-password">
          <Input
            id="new-password"
            type="password"
            autoComplete="new-password"
            required
            minLength={6}
            autoFocus
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={t.auth.register.passwordPlaceholder}
          />
        </FieldGroup>
        <FieldGroup label={t.auth.resetPassword.confirmPassword} htmlFor="confirm-password">
          <Input
            id="confirm-password"
            type="password"
            autoComplete="new-password"
            required
            minLength={6}
            value={confirmation}
            onChange={(e) => setConfirmation(e.target.value)}
            placeholder="••••••••"
          />
        </FieldGroup>
        {error && <p className="mb-3 text-sm font-medium text-danger">{error}</p>}
        <Button type="submit" fullWidth disabled={submitting}>
          {submitting ? t.auth.resetPassword.submitting : t.auth.resetPassword.submit}
        </Button>
      </form>
    </AuthShell>
  );
}
