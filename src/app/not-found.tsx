import Link from "next/link";
import { Door } from "@/components/Door";
import { button } from "@/components/ui";

export default function NotFound() {
  return (
    <Door title="Page not found">
      <p className="mt-2 text-lg">Nothing lives at this address.</p>
      <Link href="/" className={`${button.primary} mt-7 min-h-11 px-5 text-base`}>Go to the fix queue</Link>
    </Door>
  );
}
