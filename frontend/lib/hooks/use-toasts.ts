"use client";
import { useSyncExternalStore } from "react";
import { getToasts, subscribeToasts, type Toast } from "@/lib/toast-store";

const EMPTY: Toast[] = [];

export function useToasts(): Toast[] {
  return useSyncExternalStore(subscribeToasts, getToasts, () => EMPTY);
}
