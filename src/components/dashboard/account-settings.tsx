"use client";

import { useRef, useState, useTransition } from "react";
import LogoutButton from "@/app/dashboard/LogoutButton";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { PasswordInput } from "@/components/ui/password-input";
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH, newPasswordLengthMessage } from "@/lib/auth/password-policy";

export function AccountSettings({ email }: { email: string }) {
  const [isPasswordDialogOpen, setIsPasswordDialogOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [isPasswordUpdated, setIsPasswordUpdated] = useState(false);
  const [isPasswordPending, startPasswordTransition] = useTransition();
  const passwordTrigger = useRef<HTMLButtonElement>(null);

  function resetPasswordForm() {
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setPasswordError(null);
    setIsPasswordUpdated(false);
  }

  function handleOpenChange(open: boolean) {
    if (isPasswordPending) return;
    setIsPasswordDialogOpen(open);
    if (!open) {
      resetPasswordForm();
    }
  }

  function submitPasswordChange(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordError(null);

    if (newPassword.length < MIN_PASSWORD_LENGTH || newPassword.length > MAX_PASSWORD_LENGTH) {
      setPasswordError(newPasswordLengthMessage);
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordError("New passwords do not match.");
      return;
    }

    if (currentPassword === newPassword) {
      setPasswordError("Choose a password that differs from your current password.");
      return;
    }

    startPasswordTransition(async () => {
      let result: { success: boolean; error?: string };

      try {
        const response = await fetch("/api/account/password", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
        });
        result = await response.json();
      } catch {
        setPasswordError("We couldn't update your password. Please try again.");
        return;
      }

      if (!result.success) {
        setPasswordError(result.error ?? "We couldn't update your password. Please try again.");
        return;
      }

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setIsPasswordUpdated(true);
    });
  }

  return (
    <section
      aria-labelledby="account-heading"
      className="min-w-0 rounded-lg border border-border bg-surface p-5 sm:p-6"
    >
      <h2 id="account-heading" className="text-base font-semibold tracking-tight text-foreground">
        Account and security
      </h2>
      <dl className="mt-4 border-t border-border pt-4 text-sm">
        <dt className="font-medium text-foreground">Sign-in email</dt>
        <dd className="mt-1 break-all text-text-secondary">{email}</dd>
      </dl>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button
          ref={passwordTrigger}
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            resetPasswordForm();
            setIsPasswordDialogOpen(true);
          }}
        >
          Change password
        </Button>
        <LogoutButton
          label="Sign out"
          className={buttonVariants({ variant: "ghost", size: "sm" })}
        />
      </div>

      <Dialog open={isPasswordDialogOpen} onOpenChange={handleOpenChange}>
        <DialogContent onCloseAutoFocus={(event) => {
          event.preventDefault();
          passwordTrigger.current?.focus();
        }}>
          {isPasswordUpdated ? (
            <div>
              <DialogHeader>
                <DialogTitle>Password updated</DialogTitle>
                <DialogDescription>Your new password is ready to use.</DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button type="button" size="sm" onClick={() => handleOpenChange(false)}>
                  Done
                </Button>
              </DialogFooter>
            </div>
          ) : (
            <form onSubmit={submitPasswordChange}>
              <DialogHeader>
                <DialogTitle>Change password</DialogTitle>
                <DialogDescription>
                  Confirm your current password, then choose a new one.
                </DialogDescription>
              </DialogHeader>
              <DialogBody className="mt-4 space-y-4">
                <div>
                  <label htmlFor="current-password" className="text-xs font-semibold text-foreground">
                    Current password
                  </label>
                  <PasswordInput
                    id="current-password"
                    value={currentPassword}
                    onChange={(event) => {
                      setCurrentPassword(event.target.value);
                      setPasswordError(null);
                    }}
                    autoComplete="current-password"
                    required
                    disabled={isPasswordPending}
                    className="mt-1.5 bg-background/45"
                  />
                </div>
                <div>
                  <label htmlFor="new-password" className="text-xs font-semibold text-foreground">
                    New password
                  </label>
                  <PasswordInput
                    id="new-password"
                    value={newPassword}
                    onChange={(event) => {
                      setNewPassword(event.target.value);
                      setPasswordError(null);
                    }}
                    minLength={MIN_PASSWORD_LENGTH}
                    maxLength={MAX_PASSWORD_LENGTH}
                    autoComplete="new-password"
                    required
                    disabled={isPasswordPending}
                    className="mt-1.5 bg-background/45"
                  />
                </div>
                <div>
                  <label htmlFor="confirm-password" className="text-xs font-semibold text-foreground">
                    Confirm new password
                  </label>
                  <PasswordInput
                    id="confirm-password"
                    value={confirmPassword}
                    onChange={(event) => {
                      setConfirmPassword(event.target.value);
                      setPasswordError(null);
                    }}
                    minLength={MIN_PASSWORD_LENGTH}
                    maxLength={MAX_PASSWORD_LENGTH}
                    autoComplete="new-password"
                    required
                    disabled={isPasswordPending}
                    className="mt-1.5 bg-background/45"
                  />
                </div>
              {passwordError && (
                <p role="alert" className="mt-3 text-xs font-medium text-error">
                  {passwordError}
                </p>
              )}
              </DialogBody>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleOpenChange(false)}
                  disabled={isPasswordPending}
                >
                  Cancel
                </Button>
                <Button type="submit" size="sm" disabled={isPasswordPending}>
                  <span className={isPasswordPending ? "motion-status" : undefined}>
                    {isPasswordPending ? "Updating..." : "Update password"}
                  </span>
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
