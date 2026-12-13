import React from 'react';
import Button from 'react-bootstrap/Button';
import Table from 'react-bootstrap/Table';
import Dose from '../models/Dose';
import { recurrenceText } from '../utils/recurrence';
import { formatDate } from '../utils/dateFormat';
import Unit from '../models/Unit';
import { amountWithUnit, DEFAULT_UNIT } from '../utils/units';

interface DoseListProps {
    /** Jednostka leku; domyślnie tabletka. */
    unit?: Unit;
    /** Lek z „Ignoruj kontrolę ilości” - bez kolumny ilości. */
    withoutQuantity?: boolean;
    doses: Dose[];
    onEdit: (dose: Dose) => void;
    onRemove: (dose: Dose) => void;
}


function startOfDay(date: Date): Date {
    const result = new Date(date);
    result.setHours(0, 0, 0, 0);
    return result;
}

function currentWindowDays(dose: Dose): number {
    switch (dose.recurrence ?? 'interval') {
        case 'cycle': return (dose.cycleOnDays ?? 1) + (dose.cycleOffDays ?? 0);
        case 'weekdays': return 7;
        default: return dose.numberOfDays ?? 1;
    }
}

export default function DoseList({ doses, onEdit, onRemove, unit = DEFAULT_UNIT, withoutQuantity = false }: DoseListProps) {
    const today = startOfDay(new Date());
    const sortedDoses = [...doses].sort((a, b) => b.nextDoseDate.getTime() - a.nextDoseDate.getTime());

    return (
        <Table size="sm">
            <tbody>
                {sortedDoses.map(dose => {
                    const startWindowEnd = new Date(today);
                    // Okno „bieżących” dawek: odstęp, długość cyklu albo tydzień (dni tygodnia).
                    startWindowEnd.setDate(startWindowEnd.getDate() + currentWindowDays(dose));
                    const isCurrent = startOfDay(dose.nextDoseDate) <= startWindowEnd
                        && (!dose.endDate || startOfDay(dose.endDate) >= today);
                    return (
                        <tr key={`medicine-dose-${dose.id}`} className={!isCurrent ? 'text-secondary' : undefined}>
                            <td width="auto">
                                <Button variant="link" onClick={() => onEdit(dose)}>{dose.time}</Button>
                            </td>
                            {!withoutQuantity && <td width="auto" className="text-end">{amountWithUnit(dose.amount, unit)}</td>}
                            <td width="auto">{recurrenceText(dose)}</td>
                            <td style={{ textAlign: 'right', paddingRight: '5px' }}>
                                {formatDate(dose.nextDoseDate)}
                            </td>
                            <td style={{ textAlign: 'right' }}>
                                {dose.endDate
                                    ? formatDate(dose.endDate)
                                    : <small className="text-secondary">bez końca</small>}
                            </td>
                            <td className="text-end">
                                <Button onClick={() => onRemove(dose)} variant="link" className="text-danger">Usuń</Button>
                            </td>
                        </tr>
                    );
                })}
            </tbody>
        </Table>
    );
}
