"use client";

import { useState } from "react";
import Link from "next/link";
import { AuthShell } from "./AuthShell";
import { FieldGroup, Input } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { forgotPassword } from "@/lib/api";
import { useI18n } from "@/i18n/I18nProvider";
import { errorMessage } from "@/lib/error-message";

export function ForgotPasswordForm() {
  const { locale, t } = useI18n();
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await forgotPassword(email, locale);
      setSentTo(email);
    } catch (err) {
      setError(errorMessage(err, t, locale, t.auth.forgotPassword.error));
    } finally {
      setSubmitting(false);
    }
  }

  const footer = (
    <>
      {t.auth.forgotPassword.remembered}{" "}
      <Link href="/login" className="font-semibold text-brand-600 hover:underline">
        {t.auth.forgotPassword.backToSignIn}
      </Link>
    </>
  );

  if (sentTo) {
    return (
      <AuthShell title={t.auth.forgotPassword.sentTitle} subtitle={t.auth.forgotPassword.sent(sentTo)} footer={footer}>
        <Button type="button" variant="secondary" fullWidth onClick={() => setSentTo(null)}>
          {t.auth.forgotPassword.tryAgain}
        </Button>
      </AuthShell>
    );
  }

  return (
    <AuthShell title={t.auth.forgotPassword.title} subtitle={t.auth.forgotPassword.subtitle} footer={footer}>
      <form onSubmit={handleSubmit}>
        <FieldGroup label={t.auth.email}>
          <Input
            type="email"
            required
            autoFocus
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={t.auth.emailPlaceholder}
          />
        </FieldGroup>
        {error && <p className="mb-3 text-sm font-medium text-danger">{error}</p>}
        <Button type="submit" fullWidth disabled={submitting}>
          {submitting ? t.auth.forgotPassword.submitting : t.auth.forgotPassword.submit}
        </Button>
      </form>
    </AuthShell>
  );
}
