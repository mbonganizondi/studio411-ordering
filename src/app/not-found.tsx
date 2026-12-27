import Link from "next/link";
export default function NotFound() { return <main className="grid min-h-dvh place-items-center bg-yolk p-6"><div className="max-w-md"><h1 className="counter pb-4">That page isn&apos;t on the menu</h1><p className="mt-4">The link may be old, or the item may have been taken off.</p><Link href="/menu" className="btn btn-main mt-6">See the menu</Link></div></main>; }
