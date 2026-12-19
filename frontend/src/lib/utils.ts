import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));
export const money = (value:number, currency="PKR") => new Intl.NumberFormat(currency === "GBP" ? "en-GB" : "en-PK", {style:"currency",currency:currency === "GBP" ? "GBP" : "PKR",minimumFractionDigits:2}).format(value).replace("PKR", "Rs");
