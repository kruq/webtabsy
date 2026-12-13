import { getDaysText } from '../text.helpers';

/** Jak powtarza się dawka (albo godzina pomiaru); brak = co N dni (zapis sprzed cykli). */
export type RecurrenceKind = 'interval' | 'cycle' | 'weekdays';

export interface Recurring {
    recurrence?: RecurrenceKind | null;
    /** Co ile dni - dla 'interval'. */
    numberOfDays: number;
    /** Cykl: tyle dni codziennie, potem tyle dni przerwy, od daty startu. */
    cycleOnDays?: number | null;
    cycleOffDays?: number | null;
    /** Dni tygodnia jak w Date.getDay(): 0 = niedziela ... 6 = sobota. */
    weekdays?: number[] | null;
    /** „Od kiedy” - kotwica cyklu; brak w zapisach sprzed cykli. */
    startDate?: Date | null;
    endDate: Date | null;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;
// Ochrona przed błędnymi danymi przy szukaniu następnego dnia (poprawna reguła znajduje go w kilka tygodni).
const MAX_SEARCH_DAYS = 3 * 366;

/** Skróty dni tygodnia w kolejności Date.getDay(). */
export const WEEKDAY_SHORT = ['nd', 'pn', 'wt', 'śr', 'cz', 'pt', 'so'];
/** Kolejność wyświetlania: od poniedziałku. */
export const WEEKDAYS_FROM_MONDAY = [1, 2, 3, 4, 5, 6, 0];

export function startOfDay(date: Date): Date {
    const result = new Date(date.getTime());
    result.setHours(0, 0, 0, 0);
    return result;
}

export function addDays(date: Date, days: number): Date {
    const result = new Date(date.getTime());
    result.setDate(result.getDate() + days);
    return result;
}

/** Liczba dni kalendarzowych między dniami (zaokrąglona - zmiana czasu nie psuje wyniku). */
function daysBetween(from: Date, to: Date): number {
    return Math.round((startOfDay(to).getTime() - startOfDay(from).getTime()) / MS_PER_DAY);
}

/**
 * Czy dawka jest w danym dniu (lokalnym). „Co N dni” liczy się od dnia kotwicy (zapisana następna data albo dzień
 * wpisu) - tak jak przed cyklami; cykl od daty startu; dni tygodnia - wg dnia tygodnia.
 */
export function isDueOn(rule: Recurring, intervalAnchor: Date, day: Date): boolean {
    if (rule.startDate && daysBetween(rule.startDate, day) < 0) return false;
    if (rule.endDate && daysBetween(rule.endDate, day) > 0) return false;

    switch (rule.recurrence ?? 'interval') {
        case 'cycle': {
            const on = Math.max(1, rule.cycleOnDays ?? 1);
            const length = on + Math.max(0, rule.cycleOffDays ?? 0);
            const offset = daysBetween(rule.startDate ?? intervalAnchor, day);
            return offset >= 0 && offset % length < on;
        }
        case 'weekdays':
            return (rule.weekdays ?? []).includes(startOfDay(day).getDay());
        default: {
            const interval = rule.numberOfDays > 0 ? rule.numberOfDays : 1;
            const offset = daysBetween(intervalAnchor, day);
            return offset >= 0 && offset % interval === 0;
        }
    }
}

/** Pierwszy dzień z dawką po danym dniu („co N dni” liczone od tego dnia); undefined po końcu. */
export function nextDueAfter(rule: Recurring, day: Date): Date | undefined {
    const from = startOfDay(day);
    for (let i = 1; i <= MAX_SEARCH_DAYS; i++) {
        const candidate = addDays(from, i);
        if (rule.endDate && daysBetween(rule.endDate, candidate) > 0) return undefined;
        if (isDueOn(rule, from, candidate)) return candidate;
    }
    return undefined;
}

/** Pierwszy dzień z dawką od danego dnia włącznie (dla „co N dni” - ten dzień). */
export function nextDueOnOrAfter(rule: Recurring, day: Date): Date | undefined {
    const from = startOfDay(day);
    return isDueOn(rule, from, from) ? from : nextDueAfter(rule, from);
}

/** Ostatni dzień z dawką przed danym dniem, licząc od kotwicy (dla zaległych dawek); undefined, gdy brak. */
export function previousDueBefore(rule: Recurring, intervalAnchor: Date, day: Date): Date | undefined {
    const anchor = startOfDay(intervalAnchor);
    for (let candidate = addDays(startOfDay(day), -1); daysBetween(anchor, candidate) >= 0; candidate = addDays(candidate, -1)) {
        if (isDueOn(rule, anchor, candidate)) return candidate;
    }
    return undefined;
}

function daysOff(days: number): string {
    return `${days} ${days === 1 ? 'dzień' : 'dni'} przerwy`;
}

/** Opis powtarzania: „co 2 dni”, „21 dni / 7 dni przerwy”, „wt, cz”. */
export function recurrenceText(rule: Recurring): string {
    switch (rule.recurrence ?? 'interval') {
        case 'cycle':
            return `${getDaysText(rule.cycleOnDays ?? 1)} / ${daysOff(rule.cycleOffDays ?? 0)}`;
        case 'weekdays':
            return WEEKDAYS_FROM_MONDAY.filter(d => (rule.weekdays ?? []).includes(d)).map(d => WEEKDAY_SHORT[d]).join(', ');
        default:
            return `co ${getDaysText(rule.numberOfDays > 0 ? rule.numberOfDays : 1)}`;
    }
}
