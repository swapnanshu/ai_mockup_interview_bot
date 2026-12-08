import { ReactNode } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/actions/auth.actions";

const AuthLayout = async ({ children }: { children: ReactNode }) => {
  const user = await getCurrentUser();
  if (user) {
    redirect("/");
  }

  return (
    <main id="main-content" className="auth-layout">
      {children}
    </main>
  );
};

export default AuthLayout;
