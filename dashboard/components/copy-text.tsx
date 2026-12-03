"use client";
/** A button that copies prepared text (the meeting points) to the clipboard. */
import * as React from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "./ui";

export function CopyText({ text, label }: { text: string; label: string }) {
  const [done, setDone] = React.useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 2000); } catch { /* clipboard not allowed */ }
  };
  return <Button variant="outline" size="sm" onClick={copy}>{done ? <Check /> : <Copy />} {done ? "Copied" : label}</Button>;
}
