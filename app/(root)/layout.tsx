import { ReactNode } from "react";
import { redirect } from "next/navigation";

import { Navbar } from "@/app/components/Navbar";
import { getCurrentUser } from "@/lib/actions/auth.actions";

const RootLayout = async ({ children }: { children: ReactNode }) => {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/sign-in?reason=session_expired");
  }

  return (
    <div className="root-layout !mt-0 pt-0">
      <Navbar
        user={{
          id: user.id,
          name: user.name,
          email: user.email,
          candidateProfile: user.candidateProfile
            ? { headline: user.candidateProfile.headline }
            : null,
        }}
      />
      <main id="main-content" className="flex flex-col gap-10">
        {children}
      </main>
    </div>
  );
};

export default RootLayout;
