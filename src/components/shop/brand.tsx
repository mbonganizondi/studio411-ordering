import Image from "next/image";
/** Studio411's round logo with its name beside it. */
export function Wordmark({ className = "", size = 44 }: { className?: string; size?: number }) {
  return <span className={`inline-flex items-center gap-2.5 font-semibold leading-none tracking-tight ${className}`}><Image src="/brand/logo.webp" alt="" width={size} height={size} priority className="rounded-full ring-2 ring-white/85" />Studio411</span>;
}
