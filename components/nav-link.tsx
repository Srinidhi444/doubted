"use client";

import Link from "next/link";
import { useState, type ComponentProps } from "react";

/** A link that loads its page early only once someone reaches for it, not for every visitor. */
export function NavLink(props: ComponentProps<typeof Link>) {
  const [near, setNear] = useState(false);
  const reach = () => setNear(true);
  return <Link {...props} prefetch={near ? null : false} onPointerEnter={reach} onTouchStart={reach} onFocus={reach} />;
}
