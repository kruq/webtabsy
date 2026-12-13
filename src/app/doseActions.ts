import { NewDoseLogEntry } from '../models/DoseLogEntry';
import Dose from '../models/Dose';
import IMedicine from '../models/IMedicine';
import OverdueDose from '../models/OverdueDoses';
import OverdueDoseGroup from '../models/OverdueDosesGroup';
import { subtractAmount } from '../utils/fraction';
import { withTimeOfDay } from '../utils/time';
import { addDays, nextDueOnOrAfter, nextDueAfter, previousDueBefore } from '../utils/recurrence';

export type DoseAction = 'skip' | 'confirm';

export interface DoseActionResult {
    medicines: IMedicine[];
    overdueGroups: OverdueDoseGroup[];
    medicineToPersist: IMedicine | undefined;
}

/** Następny dzień z dawką po dniu zapisanej daty (wg powtarzania; „co N dni” od tego dnia), o godzinie dawki. */
function advanceNextDoseDate(dose: Dose): Date {
    const next = nextDueAfter(dose, dose.nextDoseDate) ?? addDays(startOfDay(dose.nextDoseDate), dose.numberOfDays > 0 ? dose.numberOfDays : 1);
    const [hh, mm] = dose.time.split(':');
    next.setHours(parseInt(hh, 10), parseInt(mm, 10), 0, 0);
    return next;
}

export function applyDoseAction(
    medicines: IMedicine[],
    overdueGroups: OverdueDoseGroup[],
    group: OverdueDoseGroup,
    dose: OverdueDose,
    action: DoseAction,
    takenAmount: number = dose.amount,
): DoseActionResult {
    const unchanged = { medicines, overdueGroups, medicineToPersist: undefined };
    const sourceMedicine = medicines.find(m => m.name === dose.medicineName);
    if (!sourceMedicine) return unchanged;
    const ignoreQuantity = Boolean(sourceMedicine.ignoreQuantity);
    if (action === 'confirm' && !ignoreQuantity && (takenAmount <= 0 || sourceMedicine.count < takenAmount)) return unchanged;

    const updatedDoses = sourceMedicine.doses.map(d => {
        if (d.id !== dose.id) return d;
        return { ...d, nextDoseDate: advanceNextDoseDate(d) };
    });
    const decrement = action === 'confirm' && !ignoreQuantity ? takenAmount : 0;
    const updatedMedicine: IMedicine = {
        ...sourceMedicine,
        count: subtractAmount(sourceMedicine.count, decrement),
        doses: updatedDoses,
    };

    const updatedMedicines = medicines.map(m => (m.id === updatedMedicine.id ? updatedMedicine : m));
    const updatedGroups = overdueGroups
        .map(g => {
            if (g !== group) return g;
            return new OverdueDoseGroup({ time: g.date, doses: g.doses.filter(d => d !== dose), measurements: g.measurements });
        })
        // Grupa zostaje, dopóki ma dawki albo pomiary z tej godziny.
        .filter(g => g.doses.length > 0 || g.measurements.length > 0);

    return { medicines: updatedMedicines, overdueGroups: updatedGroups, medicineToPersist: updatedMedicine };
}

export interface ConfirmAllResult {
    medicines: IMedicine[];
    overdueGroups: OverdueDoseGroup[];
    /** Dawki potwierdzone na ekranie, w kolejności z grupy - do zapisania w API. */
    confirmed: OverdueDose[];
    /** Czy dało się potwierdzić każdą dawkę z grupy (np. zapas starcza na wszystkie dawki tego samego leku). */
    allConfirmed: boolean;
}

/**
 * „Potwierdź wszystkie”: potwierdza po kolei każdą pozostałą dawkę grupy w domyślnej ilości, jak kliknięcia „Potwierdź”.
 * Każdy krok widzi stan po poprzednim, więc dwie dawki tego samego leku odejmują się od wspólnego zapasu.
 */
export function confirmAllDoses(
    medicines: IMedicine[],
    overdueGroups: OverdueDoseGroup[],
    group: OverdueDoseGroup,
): ConfirmAllResult {
    let currentMedicines = medicines;
    let currentGroups = overdueGroups;
    let currentGroup: OverdueDoseGroup | undefined = group;
    const confirmed: OverdueDose[] = [];

    for (const dose of group.doses) {
        if (!currentGroup || dose.disabled) continue;
        const result = applyDoseAction(currentMedicines, currentGroups, currentGroup, dose, 'confirm');
        if (!result.medicineToPersist) continue;
        confirmed.push(dose);
        currentMedicines = result.medicines;
        currentGroups = result.overdueGroups;
        // applyDoseAction podmienia grupę na nowy obiekt (albo usuwa ją, gdy była ostatnia dawka).
        currentGroup = currentGroups.find(g => g.date.getTime() === group.date.getTime());
    }

    return {
        medicines: currentMedicines,
        overdueGroups: currentGroups,
        confirmed,
        allConfirmed: confirmed.length === group.doses.length,
    };
}

/** Wpis historii dla leku wziętego poza grafikiem („Weź lek” w karcie leku) - z datą wzięcia. */
export function buildUnscheduledDoseLogEntry(medicine: Pick<IMedicine, 'id' | 'name'>, amount: number, takenAt: Date): NewDoseLogEntry {
    return {
        medicineId: medicine.id,
        medicineName: medicine.name,
        doseId: null,
        action: 'taken',
        amount,
        scheduledAt: takenAt,
        unscheduled: true,
    };
}

/**
 * Dawki leku po zmianie godziny wybranych dawek (Grafik): nowa godzina i ta sama godzina w dacie następnej dawki
 * (dzień bez zmian); posortowane po godzinie jak przy zapisie pojedynczej dawki.
 */
export function withDoseTimes(doses: Dose[], doseIds: Set<string>, time: string): Dose[] {
    return doses
        .map(d => (doseIds.has(d.id) ? { ...d, time, nextDoseDate: withTimeOfDay(d.nextDoseDate, time) } : d))
        .sort((a, b) => (a.time > b.time ? 1 : -1));
}

/** Lista dawek leku po zapisaniu zmienionej (albo nowej) dawki - posortowana po godzinie. */
export function withSavedDose(doses: Dose[], dose: Dose): Dose[] {
    const others = doses.filter(d => d.id !== dose.id);
    return [...others, dose].sort((a, b) => (a.time > b.time ? 1 : -1));
}

function startOfDay(date: Date): Date {
    const result = new Date(date.getTime());
    result.setHours(0, 0, 0, 0);
    return result;
}

/**
 * Dawki, które ominęły więcej niż jedno wystąpienie: ostatni dzień z dawką przed dziś jest późniejszy niż zapisana
 * data (dla „co N dni” to data starsza niż dziś minus N). Przy zakupie leku pytamy, czy zacząć je od nowa
 * (np. lek się skończył i dawki przez kilka dni nie były brane).
 */
export function staleDoses(doses: Dose[], now: Date = new Date()): Dose[] {
    const today = startOfDay(now);
    return doses.filter(dose => {
        const next = startOfDay(dose.nextDoseDate);
        const previous = previousDueBefore(dose, next, today);
        return previous !== undefined && next < previous;
    });
}

/**
 * Zaległe dawki (staleDoses) zaczynają się od nowa: „co N dni” od teraz, cykl i dni tygodnia od najbliższego dnia
 * z dawką (w cyklu nie w przerwie); pozostałe bez zmian.
 */
export function withStaleDosesReset(doses: Dose[], now: Date = new Date()): Dose[] {
    const stale = new Set(staleDoses(doses, now));
    return doses.map(d => {
        if (!stale.has(d)) return d;
        const interval = (d.recurrence ?? 'interval') === 'interval';
        return { ...d, nextDoseDate: interval ? now : nextDueOnOrAfter(d, now) ?? now };
    });
}
