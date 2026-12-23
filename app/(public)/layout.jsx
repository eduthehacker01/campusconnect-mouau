import { PublicShell } from "@/components/layout/PublicShell";

export default function PublicLayout({ children }) {
  return <PublicShell showFooter>{children}</PublicShell>;
}
