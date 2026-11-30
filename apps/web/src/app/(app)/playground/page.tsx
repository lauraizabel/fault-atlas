import { Suspense } from "react";
import { PlaygroundView } from "@/components/playground/playground-view";

export const metadata = { title: "Playground" };

export default function PlaygroundPage() {
  return (
    <Suspense>
      <PlaygroundView />
    </Suspense>
  );
}
