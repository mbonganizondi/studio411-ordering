"use client";
import { useEffect } from "react";
export function PrintNow() { useEffect(() => { const t = setTimeout(() => window.print(), 300); return () => clearTimeout(t); }, []); return <button className="btn btn-main btn-sm no-print mb-4" onClick={() => window.print()}>Print</button>; }
