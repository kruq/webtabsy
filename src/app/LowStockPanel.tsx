import React from 'react';
import Alert from 'react-bootstrap/Alert';
import Button from 'react-bootstrap/Button';
import { BsExclamationTriangle } from 'react-icons/bs';
import IMedicine from '../models/IMedicine';
import { getDaysText } from '../text.helpers';
import { formatDate } from '../utils/dateFormat';
import { lowStockMedicines, LowStockMedicine } from '../utils/lowStock';
import { PrescriptionEntry, prescriptionSummary } from '../utils/prescriptionStatus';
import { amountWithUnit } from '../utils/units';
import { useUnits } from './UnitsContext';

interface LowStockPanelProps {
    medicines: IMedicine[];
    /** Pozycje ważnych recept per id leku. */
    prescriptionEntries: Map<string, PrescriptionEntry[]>;
    /** Przejście do listy recept. */
    onOpenPrescriptions: () => void;
}

/**
 * Kończące się leki (całość zapasu, nie opakowanie); pod nazwą, wcięte - do kiedy wystarczy zapas, wg tych samych progów co kolory pól z ilością na karcie dawki,
 * plus leki doraźne (mniej niż 7 sztuk) i leki bez kontroli ilości oznaczone „Kończy się”. Pod lekiem - recepty na
 * niego zebrane w jedną informację (link do listy recept). Lek wymagający recepty, na który nie ma ważnej recepty,
 * ma „brak recepty” w tym samym wierszu co nazwa; lek bez recepty nie ma tej informacji.
 */
export default function LowStockPanel({ medicines, prescriptionEntries, onOpenPrescriptions }: LowStockPanelProps) {
    const { unitById } = useUnits();
    const items = lowStockMedicines(medicines);
    if (items.length === 0) return null;
    const urgent = items.some(i => i.level !== 'low');

    // W wierszu z nazwą: „masz 10 tab.” (albo „brak tabletek” / „kończy się”).
    const stockText = ({ medicine }: LowStockMedicine): string => {
        const unit = unitById(medicine.unitId);
        if (medicine.ignoreQuantity) return 'kończy się';
        if (medicine.count <= 0) return `brak ${unit.genitivePlural}`;
        return `masz ${amountWithUnit(medicine.count, unit)}`;
    };

    // Osobny, wcięty wiersz: „wystarczy do 12.12.26 (3 dni)”; bez prognozy (np. lek doraźny) - brak.
    const untilText = ({ medicine, days, lastDay }: LowStockMedicine): string | undefined => {
        if (medicine.ignoreQuantity || medicine.count <= 0 || days === undefined || !lastDay) return undefined;
        return `wystarczy do ${formatDate(lastDay)} (${getDaysText(days)})`;
    };

    return (
        <Alert variant={urgent ? 'danger' : 'warning'} className="py-2">
            <div className="mb-1">
                <BsExclamationTriangle style={{ verticalAlign: '-2px' }} /> <strong>Kończące się leki</strong>
            </div>
            {items.map(item => {
                const entries = prescriptionEntries.get(item.medicine.id) ?? [];
                const missingPrescription = entries.length === 0 && !item.medicine.noPrescriptionNeeded;
                const until = untilText(item);
                return (
                    <div key={item.medicine.id} className="mb-1">
                        <small>
                            <strong>{item.medicine.name}</strong> — {stockText(item)}
                            {missingPrescription && ' · brak recepty'}
                            {until && <div className="ms-3">{until}</div>}
                            {entries.length > 0 && (
                                <div className="ms-3">
                                    {/* Przycisk-link do lewej; przycisk Bootstrapa ma własny rozmiar (1rem) - <small> wyrównuje go do wiersza. */}
                                    <Button variant="link" className="alert-link p-0 border-0 align-baseline text-start" onClick={onOpenPrescriptions}>
                                        <small>{prescriptionSummary(entries, unitById(item.medicine.unitId).abbreviation)}</small>
                                    </Button>
                                </div>
                            )}
                        </small>
                    </div>
                );
            })}
        </Alert>
    );
}
