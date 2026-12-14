import { addMinutes } from "@/lib/time";
import { isWithinHours, type OperatingHours } from "./hours";

export type SlotOptions = {
  now: Date;
  intervalMinutes: number;
  /** earliest slot is at least this far from now */
  leadMinutes: number;
  horizonHours: number;
  hours: OperatingHours;
};

/** First slot boundary at or after `date + lead`. WIB is a whole-hour offset, so UTC alignment equals WIB alignment. */
export function firstSlot(now: Date, intervalMinutes: number, leadMinutes: number): Date {
  const step = intervalMinutes * 60_000;
  const earliest = now.getTime() + leadMinutes * 60_000;
  return new Date(Math.ceil(earliest / step) * step);
}

export function pickupSlots(o: SlotOptions): Date[] {
  const out: Date[] = [];
  const end = addMinutes(o.now, o.horizonHours * 60);
  for (let t = firstSlot(o.now, o.intervalMinutes, o.leadMinutes); t <= end; t = addMinutes(t, o.intervalMinutes)) {
    if (isWithinHours(o.hours, t)) out.push(t);
  }
  return out;
}

export function isValidSlot(slot: Date, o: SlotOptions): boolean {
  if (Number.isNaN(slot.getTime())) return false;
  if (slot.getTime() % (o.intervalMinutes * 60_000) !== 0) return false;
  if (slot < firstSlot(o.now, o.intervalMinutes, o.leadMinutes)) return false;
  if (slot > addMinutes(o.now, o.horizonHours * 60)) return false;
  return isWithinHours(o.hours, slot);
}
