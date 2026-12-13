import IMedicine from '../models/IMedicine';
import Dose from '../models/Dose';
import { roundAmount, subtractAmount } from './fraction';
import { isDueOn } from './recurrence';

const ZERO_TOLERANCE = 1e-6;

// Dawki bez daty końca trwają w nieskończoność - po tym horyzoncie uznajemy, że zapas wystarcza.
const FORECAST_HORIZON_DAYS = 5 * 365;

export function countAmountInCurrentPackage(medicine: IMedicine | undefined): number | undefined {
    if (!medicine) return undefined;
    const lastPackageSize = medicine.purchases.at(-1)?.numberOfTablets;
    if (!lastPackageSize) return undefined;

    const remainder = roundAmount(medicine.count % lastPackageSize);
    if (Math.abs(remainder) > ZERO_TOLERANCE) return remainder;
    if (medicine.count === 0) return undefined;
    return lastPackageSize;
}

export interface StockForecast {
    /**
     * Liczba dni od dziś do ostatniego dnia, na który starcza zapas: dzień przed pierwszą dawką, na którą już
     * brakuje leku (przy dawce co 14 dni i 2 tabletkach: 14 + 13 = 27). Gdy zapas pokrywa cały plan - dzień
     * ostatniej dawki.
     */
    days: number;
    /** Data tego dnia. */
    lastDay: Date;
    /** true, gdy zapas pokrywa cały plan dawkowania i się nie skończy. */
    coversWholePlan: boolean;
}

function startOfDay(date: Date): Date {
    const result = new Date(date.getTime());
    result.setHours(0, 0, 0, 0);
    return result;
}

function daysFromToday(today: Date, date: Date): number {
    return Math.round((startOfDay(date).getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

interface Schedule {
    dose: Dose;
    amount: number;
    /** Pierwszy dzień (licząc od dziś), w którym dawka jest przyjmowana. */
    firstDay: number;
    /** Data tego dnia - od niej liczy się „co N dni”. */
    firstDate: Date;
    /** Ostatni dzień, w którym dawka jest przyjmowana; undefined = bez końca. */
    lastDay: number | undefined;
}

function toSchedule(dose: Dose, today: Date): Schedule | undefined {
    const amount = dose.amount ?? 0;
    if (amount <= 0) return undefined;

    // Zaległe dawki (data w przeszłości) i tak trzeba przyjąć, więc liczymy je od dziś.
    const firstDay = Math.max(0, daysFromToday(today, dose.nextDoseDate));
    const lastDay = dose.endDate ? daysFromToday(today, dose.endDate) : undefined;
    if (lastDay !== undefined && lastDay < firstDay) return undefined;

    const firstDate = new Date(today.getTime());
    firstDate.setDate(firstDate.getDate() + firstDay);
    return { dose, amount, firstDay, firstDate, lastDay };
}

/** Ilość na dany dzień: pierwsza (zaległa albo najbliższa) dawka zawsze, kolejne wg powtarzania dawki. */
function amountDueOn(schedules: Schedule[], today: Date, day: number): number {
    return schedules.reduce((total, s) => {
        if (day < s.firstDay) return total;
        if (s.lastDay !== undefined && day > s.lastDay) return total;
        if (day === s.firstDay) return total + s.amount;
        const date = new Date(today.getTime());
        date.setDate(date.getDate() + day);
        return isDueOn(s.dose, s.firstDate, date) ? total + s.amount : total;
    }, 0);
}

/**
 * Symuluje dzień po dniu przyjmowanie dawek, uwzględniając ich datę początku, końca
 * i częstotliwość, i zwraca informację, na jak długo wystarczy aktualny zapas.
 * Zwraca undefined, gdy nie ma zapasu albo nie ma już żadnych dawek do przyjęcia.
 */
export function forecastStock(medicine: IMedicine): StockForecast | undefined {
    if (!medicine.count || medicine.count <= 0) return undefined;

    const today = startOfDay(new Date());
    const schedules = (medicine.doses ?? [])
        .map(dose => toSchedule(dose, today))
        .filter((s): s is Schedule => s !== undefined);
    if (schedules.length === 0) return undefined;

    const horizon = schedules.every(s => s.lastDay !== undefined)
        ? Math.max(...schedules.map(s => s.lastDay as number))
        : FORECAST_HORIZON_DAYS;

    let remaining = medicine.count;
    let lastCoveredDay = -1;
    let ranOut = false;

    for (let day = 0; day <= horizon; day++) {
        const due = amountDueOn(schedules, today, day);
        if (due === 0) continue;
        if (remaining - due < -ZERO_TOLERANCE) {
            // Lek trzeba mieć dopiero na tę dawkę, więc zapas starcza do dnia przed nią.
            ranOut = true;
            lastCoveredDay = day - 1;
            break;
        }
        remaining = subtractAmount(remaining, due);
        lastCoveredDay = day;
    }

    if (lastCoveredDay < 0 && !ranOut) return undefined;

    const days = Math.max(0, lastCoveredDay);
    const lastDay = new Date(today.getTime());
    lastDay.setDate(lastDay.getDate() + days);
    return { days, lastDay, coversWholePlan: !ranOut };
}

/** Czy lek ma jeszcze dawki do przyjęcia (od dziś, z ilością większą od 0). */
export function hasActiveDoses(medicine: IMedicine): boolean {
    const today = startOfDay(new Date());
    return (medicine.doses ?? []).some(dose => toSchedule(dose, today) !== undefined);
}

/** Na jak długo starcza zapas: brak, do 3 dni, do 7 dni, więcej (albo zapas nie zmaleje / pokrywa cały plan). */
export type StockLevel = 'empty' | 'critical' | 'low' | 'ok';

export function stockLevel(medicine: IMedicine): StockLevel {
    if (!medicine.count || medicine.count <= 0) return 'empty';
    const forecast = forecastStock(medicine);
    if (!forecast || forecast.coversWholePlan || forecast.days > 7) return 'ok';
    return forecast.days > 3 ? 'low' : 'critical';
}
