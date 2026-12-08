import { getCurrentUser } from "@/lib/actions/auth.actions";
import { BRAND } from "@/constants/brand";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ReactNode } from "react";

const RootLayout = async ({ children }: { children: ReactNode }) => {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/sign-in?reason=session_expired");
  }

  return (
    <div className="root-layout">
      <nav aria-label="Primary">
        <Link href="/" className="flex gap-2 items-center w-fit">
          <Image src="/logo.svg" alt="" width={38} height={32} aria-hidden="true" />
          <span className="text-2xl font-semibold text-primary-100">
            {BRAND.name}
          </span>
        </Link>
      </nav>
      <main id="main-content">{children}</main>
    </div>
  );
};

export default RootLayout;
