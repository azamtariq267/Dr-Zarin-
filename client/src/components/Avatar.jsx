import { useState } from "react";
import { assetUrl } from "../lib/api";
import { initials } from "./ui";

// Profile picture, or initials when there is none (or the signed link expired).
export default function Avatar({ src, name = "", size = 36, className = "" }) {
  const [failed, setFailed] = useState(false);
  const url = !failed && assetUrl(src);
  return url
    ? <img src={url} alt="" width={size} height={size} onError={() => setFailed(true)} style={{ width: size, height: size }} className={`shrink-0 rounded-full object-cover ${className}`} />
    : <span aria-hidden style={{ width: size, height: size, fontSize: Math.max(11, size / 2.8) }} className={`grid shrink-0 place-items-center rounded-full bg-purple-100 font-semibold text-purple-700 dark:bg-purple-500/20 dark:text-purple-200 ${className}`}>{initials(name)}</span>;
}
