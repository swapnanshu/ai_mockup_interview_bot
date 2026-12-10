"use client";

import { Suspense } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2, Info } from "lucide-react";
import { toast } from "sonner";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
} from "firebase/auth";

import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import FormField from "./FormField";
import { auth } from "@/firebase/client";
import { signIn, signUp } from "@/lib/actions/auth.actions";
import { BRAND } from "@/constants/brand";
import { getSafeRedirectPath } from "@/lib/auth/safeRedirect";
import { mapFirebaseAuthError } from "@/lib/errors/userFriendlyError";

const authFormSchema = (type: FormType) => {
  return z.object({
    name:
      type === "sign-up"
        ? z.string().trim().min(2, "Please enter your name (at least 2 characters).")
        : z.string().optional(),
    email: z.string().trim().email("Please enter a valid email address."),
    password: z
      .string()
      .min(6, "Password must be at least 6 characters."),
  });
};

function AuthFormInner({ type }: { type: FormType }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isSignIn = type === "sign-in";

  const rawNext = searchParams.get("next");
  const safeNext = getSafeRedirectPath(rawNext, "/");
  const isSessionExpired =
    isSignIn && searchParams.get("reason") === "session_expired";

  const formSchema = authFormSchema(type);
  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: "",
      email: "",
      password: "",
    },
  });

  const { isSubmitting } = form.formState;

  async function onSubmit(values: z.infer<typeof formSchema>) {
    try {
      if (isSignIn) {
        const { email, password } = values;

        const userCredential = await signInWithEmailAndPassword(
          auth,
          email,
          password
        );

        const idToken = await userCredential.user.getIdToken();
        if (!idToken) {
          toast.error("Sign In Failed", {
            description: "Unable to verify your session. Please try again.",
          });
          return;
        }

        const result = await signIn({
          email,
          idToken,
        });

        if (!result?.success) {
          toast.error("Sign In Failed", {
            description:
              result?.message || "Unable to sign in. Please try again.",
          });
          return;
        }

        toast.success("Signed in successfully!");
        router.push(safeNext);
        router.refresh();
      } else {
        const { name, email, password } = values;

        const userCredential = await createUserWithEmailAndPassword(
          auth,
          email,
          password
        );

        const result = await signUp({
          uid: userCredential.user.uid,
          name: name!,
          email,
          password,
        });

        if (!result?.success) {
          toast.error("Could Not Create Account", {
            description:
              result?.message || "Failed to create account. Please try again.",
          });
          return;
        }

        toast.success(
          result.message || "Account created successfully. Please sign in."
        );
        const signInTarget =
          safeNext !== "/"
            ? `/sign-in?next=${encodeURIComponent(safeNext)}`
            : "/sign-in";
        router.push(signInTarget);
      }
    } catch (error) {
      const friendly = mapFirebaseAuthError(error);
      toast.error(friendly.title, {
        description: friendly.message,
      });
    }
  }

  const alternateHref = (() => {
    const base = isSignIn ? "/sign-up" : "/sign-in";
    return safeNext !== "/" ? `${base}?next=${encodeURIComponent(safeNext)}` : base;
  })();

  return (
    <div className="card-border w-full max-w-[480px]">
      <div className="flex flex-col gap-6 card p-6 sm:p-10">
        <div className="flex flex-row gap-2.5 items-center justify-center">
          <Image
            src="/logo.svg"
            alt=""
            width={32}
            height={32}
            aria-hidden="true"
          />
          <span className="text-2xl font-semibold text-primary-100">
            {BRAND.name}
          </span>
        </div>

        <div className="text-center space-y-1.5">
          <h1 className="text-2xl sm:text-3xl font-semibold text-white">
            {isSignIn ? "Welcome back" : "Create your account"}
          </h1>
          <p className="text-sm text-light-400">{BRAND.tagline}</p>
        </div>

        {isSessionExpired && (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-xl border border-primary-200/30 bg-primary-200/10 px-4 py-3 text-sm text-light-100"
          >
            <Info
              className="size-4 shrink-0 mt-0.5 text-primary-200"
              aria-hidden="true"
            />
            <span>
              Your session has expired. Please sign in again to continue.
            </span>
          </div>
        )}

        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onSubmit)}
            noValidate
            className="w-full space-y-5 mt-1 form"
          >
            {!isSignIn && (
              <FormField
                name="name"
                label="Name"
                placeholder="Your full name"
                autoComplete="name"
                disabled={isSubmitting}
                control={form.control}
              />
            )}
            <FormField
              name="email"
              label="Email"
              type="email"
              placeholder="you@example.com"
              autoComplete="email"
              disabled={isSubmitting}
              control={form.control}
            />
            <FormField
              name="password"
              label="Password"
              type="password"
              placeholder={
                isSignIn ? "Enter your password" : "At least 6 characters"
              }
              autoComplete={isSignIn ? "current-password" : "new-password"}
              disabled={isSubmitting}
              control={form.control}
            />
            <Button className="btn" type="submit" disabled={isSubmitting}>
              {isSubmitting ? (
                <span className="inline-flex items-center justify-center gap-2">
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  {isSignIn ? "Signing in..." : "Creating account..."}
                </span>
              ) : isSignIn ? (
                "Sign In"
              ) : (
                "Create an Account"
              )}
            </Button>
          </form>
        </Form>

        <p className="text-center text-sm text-light-400">
          {isSignIn ? "No account yet?" : "Have an account already?"}
          <Link
            href={alternateHref}
            className="font-semibold text-primary-200 hover:underline ml-1.5"
          >
            {isSignIn ? "Sign Up" : "Sign In"}
          </Link>
        </p>
      </div>
    </div>
  );
}

export const AuthForm = ({ type }: { type: FormType }) => {
  return (
    <Suspense fallback={null}>
      <AuthFormInner type={type} />
    </Suspense>
  );
};
