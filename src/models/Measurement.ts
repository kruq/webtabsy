import { RecurrenceKind } from '../utils/recurrence';

/** Typ liczby wartości pomiaru. */
export type MeasurementValueKind = 'integer' | 'decimal';

export interface MeasurementValueDefinition {
    id: string;
    /** Tylko przy kilku wartościach (np. Skurczowe / Rozkurczowe); przy jednej - brak. */
    name?: string | null;
    unit: string;
    kind: MeasurementValueKind;
}

/** Co mierzymy (np. waga, ciśnienie) - definiuje administrator, wspólne dla wszystkich użytkowników. */
export interface MeasurementDefinition {
    id: string;
    name: string;
    values: MeasurementValueDefinition[];
}

/** Jedna godzina harmonogramu pomiaru (jak dawka leku). */
export interface MeasurementSlot {
    id: string;
    time: string;
    numberOfDays: number;
    nextDate: Date;
    endDate: Date | null;
    /** Powtarzanie jak przy dawkach (utils/recurrence). */
    recurrence?: RecurrenceKind | null;
    cycleOnDays?: number | null;
    cycleOffDays?: number | null;
    weekdays?: number[] | null;
    startDate?: Date | null;
}

/** Harmonogram pomiaru użytkownika - jeden na definicję. */
export interface Measurement {
    id: string;
    definitionId: string;
    slots: MeasurementSlot[];
}

export interface MeasurementValue {
    valueId: string;
    value: number;
}

export interface MeasurementEntry {
    id: string;
    definitionId: string;
    values: MeasurementValue[];
    measuredAt: Date;
    slotId?: string | null;
}

/** Zaplanowany na dziś pomiar - karta na zakładce Status. */
export interface DueMeasurement {
    measurementId: string;
    slotId: string;
    definitionId: string;
    name: string;
    time: string;
    date: Date;
    /** Zapis w toku - karta nieaktywna. */
    disabled?: boolean;
}
