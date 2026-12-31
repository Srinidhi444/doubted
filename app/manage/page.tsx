import type { Metadata } from "next";
import { ManageLink } from "@/components/manage-link";

export const metadata: Metadata = { title: "Your private link", robots: { index: false } };

export default function ManagePage() {
  return <ManageLink />;
}
