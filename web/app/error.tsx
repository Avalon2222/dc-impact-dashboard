"use client";
import { useEffect } from "react";
import { Lost } from "@/components/shell/Lost";

export default function ErrorPage({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => console.error(error), [error]);
  return <Lost kind="broken" retry={reset} />;
}
