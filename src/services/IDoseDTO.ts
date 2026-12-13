import { RecurrenceKind } from "../utils/recurrence";

export default interface IDoseDTO
 {
    id: string,
    time: string,
    amount: number,
    numberOfDays: number,
    nextDoseDate: string,
    endDate: string | null,
    recurrence?: RecurrenceKind | null,
    cycleOnDays?: number | null,
    cycleOffDays?: number | null,
    weekdays?: number[] | null,
    startDate?: string | null
}