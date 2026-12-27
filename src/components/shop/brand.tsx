/** Text wordmark standing in until the real logo file is supplied. Swap the contents of this one component. */
export function Wordmark({ className = "" }: { className?: string }) {
  return <span className={`inline-flex items-baseline font-[820] leading-none tracking-[-0.03em] ${className}`} style={{ fontStretch: "122%" }}>Studio411<span aria-hidden className="ml-[.06em] inline-block h-[.17em] w-[.62em] translate-y-[.1em] bg-chilli" /></span>;
}
