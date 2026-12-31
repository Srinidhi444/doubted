import type { Metadata } from "next";
import { Confirm } from "@/components/confirm";

export const metadata: Metadata = { title: "Did they do it?", robots: { index: false } };

export default function ConfirmPage() {
  return <Confirm />;
}
