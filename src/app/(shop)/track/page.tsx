import { ActionForm } from "@/components/shop/forms";
import { findOrder } from "../actions";
export const metadata = { title: "Track an order" };
export default function Track() { return <div className="wrap max-w-xl pt-8"><h1>Track an order</h1><p className="mb-6 mt-3">Your order number is in your confirmation email and starts with S411.</p><ActionForm action={findOrder} button="Find my order" fields={[{ name: "reference", label: "Order number", autoComplete: "off", maxLength: 20 }, { name: "contact", label: "Email or mobile number you ordered with", autoComplete: "email", maxLength: 200 }]} /></div>; }
