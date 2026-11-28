import { clsx, type ClassValue } from "clsx";

/** Join class names (clsx). Later classes do not override earlier ones automatically, so avoid conflicts. */
export function cn(...inputs: ClassValue[]): string {
  return clsx(inputs);
}
