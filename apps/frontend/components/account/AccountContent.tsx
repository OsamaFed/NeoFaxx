"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Compass, Pencil } from "lucide-react";
import {
  updateName,
  changeEmail,
  confirmEmailChange,
  changePassword,
  deleteAccount,
  logout,
  type Profile,
  type ProfileActionState,
} from "@/actions/auth";
import type { Goals } from "@/actions/goals";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetFooter } from "@/components/ui/sheet";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useLocale } from "@/components/providers/LocaleProvider";
import { toast } from "@/components/ui/toast";
import { localizeDigits } from "@/lib/i18n/dictionary";
import { translateServerError } from "@/lib/i18n/serverErrors";
import { FIRST_TOUR_PATH } from "@/lib/tour/steps";
import { restartTour } from "@/lib/tour/storage";

type EditField = "name" | "email" | "password" | null;

export function AccountContent({ profile, goals }: { profile: Profile | null; goals: Goals | null }) {
  const { t, locale } = useLocale();
  const router = useRouter();
  const [loggingOut, startLogout] = useTransition();
  const [editing, setEditing] = useState<EditField>(null);
  // Reset keyed forms on open, not close, to preserve their exit transition.
  const [editSession, setEditSession] = useState(0);

  function openEditor(field: Exclude<EditField, null>) {
    setEditSession((session) => session + 1);
    setEditing(field);
  }

  function handleReplayTour() {
    if (!profile) return;
    restartTour(String(profile.id));
    router.push(FIRST_TOUR_PATH);
  }

  function handleLogout() {
    startLogout(async () => {
      const result = await logout();
      if (!result.revoked) toast.error(t("logoutRevocationFailed"));
      router.push("/login");
      // Refresh the cached root layout's signed-in logo target after cookie deletion.
      router.refresh();
    });
  }

  return (
    <main className="flex-1 bg-background">
      <div className="mx-auto flex w-full max-w-md flex-col gap-5 p-4 pb-[calc(6rem+env(safe-area-inset-bottom))]">
        <h1 className="sr-only">{t("account")}</h1>

        {profile ? (
          <>
            <div className="flex justify-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-muted text-xl font-bold text-foreground">
                {profile.name.charAt(0).toUpperCase()}
              </div>
            </div>

            <Card>
              <CardContent className="flex flex-col divide-y divide-border">
                <AccountRow label={t("name")} value={profile.name} onEdit={() => openEditor("name")} />
                <AccountRow label={t("email")} value={profile.email} onEdit={() => openEditor("email")} />
                <AccountRow label={t("password")} value="••••••••" onEdit={() => openEditor("password")} />
              </CardContent>
            </Card>

            <EditFieldSheet
              key={`name-${editSession}`}
              open={editing === "name"}
              onOpenChange={(open) => setEditing(open ? "name" : null)}
              title={t("name")}
              action={updateName}
              fieldName="newName"
              fieldLabel={t("name")}
              defaultValue={profile.name}
            />
            <EmailSheet
              key={`email-${editSession}`}
              open={editing === "email"}
              onOpenChange={(open) => setEditing(open ? "email" : null)}
              defaultEmail={profile.email}
            />
            <PasswordSheet open={editing === "password"} onOpenChange={(open) => setEditing(open ? "password" : null)} />
          </>
        ) : (
          <p className="rounded-2xl border border-border bg-card p-6 text-center text-sm text-muted-foreground">
            {t("somethingWentWrong")}
          </p>
        )}

        <Link href="/goals" className="flex items-start justify-between rounded-2xl border border-border bg-card p-4">
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium text-muted-foreground">{t("goals")}</span>
            {goals ? (
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm tabular-nums text-foreground">
                <span>
                  {t("targetCalories")}: <span className="font-semibold">{localizeDigits(goals.calories, locale)}</span>
                </span>
                <span>
                  {t("proteinG")}: <span className="font-semibold">{localizeDigits(goals.protein, locale)}</span>
                </span>
                <span>
                  {t("carbsG")}: <span className="font-semibold">{localizeDigits(goals.carbs, locale)}</span>
                </span>
                <span>
                  {t("fatG")}: <span className="font-semibold">{localizeDigits(goals.fat, locale)}</span>
                </span>
              </div>
            ) : (
              <span className="text-sm text-muted-foreground">{t("somethingWentWrong")}</span>
            )}
          </div>
          <Pencil className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" />
        </Link>

        <Button type="button" variant="outline" className="w-full" disabled={!profile} onClick={handleReplayTour}>
          <Compass aria-hidden="true" />
          {t("tourRestart")}
        </Button>

        <AlertDialog>
          <AlertDialogTrigger render={<Button variant="outline" disabled={loggingOut} />}>
            {t("logout")}
          </AlertDialogTrigger>
          <AlertDialogContent className="bg-card border-border">
            <AlertDialogHeader>
              <AlertDialogTitle className="text-foreground">{t("logoutTitle")}</AlertDialogTitle>
              <AlertDialogDescription className="text-muted-foreground">
                {t("logoutWarning")}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
              <AlertDialogAction disabled={loggingOut} onClick={handleLogout}>
                {loggingOut ? t("loggingOut") : t("confirmLogout")}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {profile && (
          <DeleteAccountButton hasPassword={profile.hasPassword ?? true} email={profile.email} />
        )}
      </div>
    </main>
  );
}

function AccountRow({ label, value, onEdit }: { label: string; value: string; onEdit: () => void }) {
  return (
    <div className="flex items-center justify-between py-3 first:pt-0 last:pb-0">
      <div className="flex flex-col">
        <span className="text-xs text-muted-foreground">{label}</span>
        <span className="text-sm font-medium text-foreground">{value}</span>
      </div>
      <button
        type="button"
        onClick={onEdit}
        aria-label={label}
        className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <Pencil className="h-4 w-4" />
      </button>
    </div>
  );
}

function EditFieldSheet({
  open,
  onOpenChange,
  title,
  action,
  fieldName,
  fieldLabel,
  defaultValue,
  type = "text",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  action: (prevState: ProfileActionState, formData: FormData) => Promise<ProfileActionState>;
  fieldName: string;
  fieldLabel: string;
  defaultValue: string;
  type?: string;
}) {
  const { t, locale } = useLocale();
  const [state, formAction, pending] = useActionState<ProfileActionState, FormData>(action, {});
  const error = state.messageKey
    ? t(state.messageKey)
    : state.message
      ? translateServerError(locale, state.message)
      : undefined;
  // Controlled to accept saved profile updates without Base UI defaultValue warnings.
  // The parent's open counter remounts this with fresh initial values on each open.
  const [value, setValue] = useState(defaultValue);

  useEffect(() => {
    if (state.success) {
      toast.success(t("saved"), { id: "profile-saved" });
      onOpenChange(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  // Submitting an unchanged value is a no-op, not a server round trip (and for
  // the email sheet it must never be treated as "already registered").
  const normalized = type === "email" ? value.trim().toLowerCase() : value.trim();
  const original = type === "email" ? defaultValue.trim().toLowerCase() : defaultValue.trim();
  const unchanged = normalized === original;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="bg-card border-border">
        <SheetHeader>
          <SheetTitle>{title}</SheetTitle>
        </SheetHeader>
        <form
          action={formAction}
          onSubmit={(event) => {
            if (unchanged) {
              event.preventDefault();
              onOpenChange(false);
            }
          }}
          className="flex flex-col gap-3 px-4"
        >
          <div className="flex flex-col gap-2">
            <Label htmlFor={fieldName}>{fieldLabel}</Label>
            <Input
              id={fieldName}
              name={fieldName}
              type={type}
              value={value}
              onChange={(event) => setValue(event.target.value)}
              required
            />
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <SheetFooter className="p-0">
            <Button disabled={pending || unchanged} type="submit">
              {pending ? t("saving") : t("save")}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}

function EmailSheet({
  open,
  onOpenChange,
  defaultEmail,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultEmail: string;
}) {
  const { t, locale } = useLocale();
  const router = useRouter();
  const [requestState, requestAction, requestPending] = useActionState<ProfileActionState, FormData>(changeEmail, {});
  const [confirmState, confirmAction, confirmPending] = useActionState<ProfileActionState, FormData>(confirmEmailChange, {});
  // The server tells us when a code was sent. "Use a different email" only
  // hides that confirmation step; submitting again asks for a new code.
  const [requestNewEmail, setRequestNewEmail] = useState(false);
  const [value, setValue] = useState(defaultEmail);
  const normalized = value.trim().toLowerCase();
  const showingConfirm = Boolean(requestState.verificationRequired)
    && !requestNewEmail
    && !requestPending
    && requestState.pendingEmail === normalized;
  const pendingEmail = requestState.pendingEmail ?? normalized;

  const requestError = requestState.messageKey
    ? t(requestState.messageKey)
    : requestState.message
      ? translateServerError(locale, requestState.message)
      : undefined;
  const confirmError = confirmState.messageKey
    ? t(confirmState.messageKey)
    : confirmState.message
      ? translateServerError(locale, confirmState.message)
      : undefined;

  useEffect(() => {
    if (requestState.success) {
      toast.success(t("saved"), { id: "profile-saved" });
      onOpenChange(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestState]);

  useEffect(() => {
    if (confirmState.success) {
      toast.success(t("emailChanged"), { id: "profile-saved" });
      onOpenChange(false);
      router.refresh();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [confirmState]);

  const unchanged = normalized === defaultEmail.trim().toLowerCase();

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="bg-card border-border">
        <SheetHeader>
          <SheetTitle>{t("email")}</SheetTitle>
        </SheetHeader>
        {!showingConfirm ? (
          <form
            action={requestAction}
            onSubmit={(event) => {
              if (unchanged) {
                event.preventDefault();
                onOpenChange(false);
                return;
              }
              setRequestNewEmail(false);
            }}
            className="flex flex-col gap-3 px-4"
          >
            <div className="flex flex-col gap-2">
              <Label htmlFor="newEmail">{t("email")}</Label>
              <Input
                id="newEmail"
                name="newEmail"
                type="email"
                value={value}
                onChange={(event) => setValue(event.target.value)}
                required
              />
            </div>
            {requestError && <p className="text-sm text-destructive">{requestError}</p>}
            <SheetFooter className="p-0">
              <Button disabled={requestPending || unchanged} type="submit">
                {requestPending ? t("saving") : t("save")}
              </Button>
            </SheetFooter>
          </form>
        ) : (
          <form action={confirmAction} className="flex flex-col gap-3 px-4">
            <p className="text-sm text-muted-foreground">
              {t("emailVerificationSent", { email: pendingEmail })}
            </p>
            <div className="flex flex-col gap-2">
              <Label htmlFor="emailVerificationCode">{t("emailCodeLabel")}</Label>
              <Input
                id="emailVerificationCode"
                name="code"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="\d{6}"
                maxLength={6}
                required
              />
            </div>
            {confirmError && <p className="text-sm text-destructive">{confirmError}</p>}
            <SheetFooter className="p-0">
              <Button disabled={confirmPending} type="submit">
                {confirmPending ? t("saving") : t("verifyEmail")}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={confirmPending}
                onClick={() => setRequestNewEmail(true)}
              >
                {t("changeEmailBack")}
              </Button>
            </SheetFooter>
          </form>
        )}
      </SheetContent>
    </Sheet>
  );
}

function PasswordSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t, locale } = useLocale();
  const router = useRouter();
  const [state, formAction, pending] = useActionState<ProfileActionState, FormData>(changePassword, {});
  const error = state.messageKey
    ? t(state.messageKey)
    : state.message
      ? translateServerError(locale, state.message)
      : undefined;

  useEffect(() => {
    if (state.success) {
      toast.success(t("passwordChangedRelogin"), { id: "profile-saved" });
      onOpenChange(false);
      router.push("/login");
      router.refresh();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="bg-card border-border">
        <SheetHeader>
          <SheetTitle>{t("password")}</SheetTitle>
        </SheetHeader>
        <form key={open ? "password-open" : "password-closed"} action={formAction} className="flex flex-col gap-3 px-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="currentPassword">{t("currentPassword")}</Label>
            <Input id="currentPassword" name="currentPassword" type="password" required />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="newPassword">{t("newPassword")}</Label>
            <Input id="newPassword" name="newPassword" type="password" minLength={8} required />
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <SheetFooter className="p-0">
            <Button disabled={pending} type="submit">
              {pending ? t("saving") : t("save")}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}

function DeleteAccountButton({ hasPassword, email }: { hasPassword: boolean; email: string }) {
  const { t, locale } = useLocale();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [credential, setCredential] = useState("");

  function handleDelete() {
    setError(null);
    startTransition(async () => {
      const result = await deleteAccount(
        hasPassword ? { currentPassword: credential } : { confirmEmail: credential }
      );
      if (result.success) {
        router.push("/login");
        // Refresh the cached root layout's signed-in logo target, as on logout.
        router.refresh();
      } else {
        setError(
          result.messageKey
            ? t(result.messageKey)
            : translateServerError(locale, result.message)
        );
      }
    });
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) {
          setCredential("");
          setError(null);
        }
      }}
    >
      <AlertDialogTrigger render={<Button variant="destructive" />}>{t("deleteAccount")}</AlertDialogTrigger>
      <AlertDialogContent className="bg-card border-border">
        <AlertDialogHeader>
          <AlertDialogTitle className="text-foreground">{t("deleteAccount")}</AlertDialogTitle>
          <AlertDialogDescription className="text-muted-foreground">
            {t("deleteAccountWarning")}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="flex flex-col gap-2">
          <Label htmlFor="delete-confirm">
            {hasPassword ? t("currentPassword") : t("deleteConfirmEmailHint")}
          </Label>
          <Input
            id="delete-confirm"
            type={hasPassword ? "password" : "email"}
            value={credential}
            onChange={(e) => setCredential(e.target.value)}
            placeholder={hasPassword ? undefined : email}
            autoComplete={hasPassword ? "current-password" : "email"}
            required
          />
        </div>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <AlertDialogFooter>
          <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={isPending || credential.trim() === ""}
            onClick={handleDelete}
          >
            {isPending ? t("deleting") : t("confirmDelete")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
