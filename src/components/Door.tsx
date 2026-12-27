import type { ReactNode } from "react";
import { BigTag } from "./ui";

// Pages seen before anyone is inside the app: one manila tag on the enamel.
export function Door({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="flex flex-1 items-center justify-center bg-enamel p-4 sm:p-8">
      <BigTag tone="manila" className="settle w-full max-w-xl sm:py-12">
        <h1 className="text-3xl leading-tight font-bold sm:text-4xl">{title}</h1>
        {children}
      </BigTag>
    </main>
  );
}
