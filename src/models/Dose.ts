import IDoseDTO from "../services/IDoseDTO";
import { RecurrenceKind } from "../utils/recurrence";

export default class Dose {
    id: string;
    time: string;
    amount: number;
    nextDoseDate: Date;
    endDate: Date | null;
    numberOfDays: number;
    /** Powtarzanie (brak = co numberOfDays dni) - zob. utils/recurrence. */
    recurrence?: RecurrenceKind | null;
    cycleOnDays?: number | null;
    cycleOffDays?: number | null;
    weekdays?: number[] | null;
    /** „Od kiedy” - kotwica cyklu; brak w dawkach sprzed cykli. */
    startDate?: Date | null;

    constructor(id: string,
        time: string,
        amount: number,
        numberOfDays: number,
        nextDoseDate: Date,
        endDate: Date | null = null) {
        this.id = id;
        this.time = time;
        this.amount = amount;
        this.numberOfDays = numberOfDays > 0 ? numberOfDays : 1;
        this.nextDoseDate = nextDoseDate;
        this.endDate = endDate;
    }

    public static fromDTO(dtoObj: IDoseDTO) {
        const dose = new Dose(
            dtoObj.id,
            dtoObj.time,
            dtoObj.amount,
            dtoObj.numberOfDays,
            new Date(dtoObj.nextDoseDate.toString()),
            (dtoObj.endDate && new Date(dtoObj.endDate?.toString())) || null
        );
        dose.recurrence = dtoObj.recurrence ?? null;
        dose.cycleOnDays = dtoObj.cycleOnDays ?? null;
        dose.cycleOffDays = dtoObj.cycleOffDays ?? null;
        dose.weekdays = dtoObj.weekdays ?? null;
        dose.startDate = dtoObj.startDate ? new Date(dtoObj.startDate) : null;
        return dose;
    }
}