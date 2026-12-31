import Link from "next/link";
import { Message } from "@/components/message";

export default function NotFound() {
  return (
    <Message title="There’s nothing here." action={<Link href="/" className="btn btn-solid">Post your goal</Link>}>
      The goal may have been deleted by its owner or taken down for review.
    </Message>
  );
}
