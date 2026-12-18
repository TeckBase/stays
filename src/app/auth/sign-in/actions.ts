"use server";

import { redirect } from "next/navigation";
import { getAuth, isEmailAllowed } from "@/lib/auth/server";

export type SignInState = {
  error: string;
} | null;

export async function signInWithEmail(
  _prevState: SignInState,
  formData: FormData,
): Promise<SignInState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!email || !password) {
    return { error: "Enter both your email and password." };
  }

  if (!isEmailAllowed(email)) {
    return { error: "This email is not authorized for Stays." };
  }

  let errorMessage = "";
  try {
    const { error } = await getAuth().signIn.email({
      email,
      password,
    });
    if (error) {
      errorMessage =
        error.message || "Invalid email or password. Please try again.";
    }
  } catch (err) {
    console.error("Sign in failed:", err);
    errorMessage = "Unable to connect to authentication server.";
  }

  if (errorMessage) {
    return { error: errorMessage };
  }

  redirect("/");
}
